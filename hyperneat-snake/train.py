"""Evolve a CPPN using common-seed batched Snake games."""

import argparse
import copy
import gzip
import hashlib
import json
from itertools import count
from pathlib import Path
import pickle
import random
import shutil
import time

import neat
import torch

from experiment import (load_artifact, preserve_counter, preserve_node_counter, resolve_device, rollout,
                        save_artifact, seed_set, synchronize)
from hyperneat.substrate import Policy, Substrate
from curriculum import obstacle_challenges, challenge_accuracy, challenge_margin


def load_config(population=64, seed=42, mutation_scale=1., channel_cppn=False):
    config = neat.Config(neat.DefaultGenome, neat.DefaultReproduction,
                         neat.DefaultSpeciesSet, neat.DefaultStagnation,
                         str(Path(__file__).with_name("neat.cfg")))
    config.pop_size, config.seed = population, seed
    if channel_cppn:
        config.genome_config.num_outputs = 4
        config.genome_config.output_keys = [0, 1, 2, 3]
    for key in ["weight_mutate_power", "bias_mutate_power", "response_mutate_power"]:
        setattr(config.genome_config, key, getattr(config.genome_config, key) * mutation_scale)
    return config


def normalized_settings(settings):
    result = dict(settings)
    for key, value in {"body_mode": "binary", "collision_penalty": 0., "starvation_penalty": 0.,
                       "validation_candidates": 1, "validation_games": max(16, settings["games"]),
                       "warm_start": None, "safety_bonus": 0., "challenge_per_action": 32,
                       "safety_pretrain": 0, "pretrain_bonus": 40., "challenge_margin": False,
                       "mutation_scale": 1., "channel_cppn": False}.items():
        result.setdefault(key, value)
    return result


def initialize_from_artifact(evolution, path):
    """Seed half the population with an evolved CPPN and mutations of it.

    Innovation ids are re-registered in the new population so crossover aligns
    equivalent connections; no learned action is replaced by a heuristic.
    """
    saved = load_artifact(path)
    source = saved["genome"]
    gc = evolution.config.genome_config
    old_gc = saved["config"].genome_config
    expanding = gc.output_keys == [0, 1, 2, 3] and old_gc.output_keys == [0, 1]
    if (gc.input_keys != old_gc.input_keys or (gc.output_keys != old_gc.output_keys and not expanding)
            or not old_gc.feed_forward):
        raise ValueError("Warm-start CPPN interfaces must match the current configuration")
    tracker = evolution.reproduction.innovation_tracker
    gc.node_indexer = count(max([*source.nodes, *(key for g in evolution.population.values() for key in g.nodes)]) + 1)
    # Clones share ancestral node/connection IDs. Only subsequent mutations
    # allocate distinct IDs; remapping separately per clone breaks crossover.
    remap = {node: next(gc.node_indexer) for node in source.nodes if expanding and node in {2, 3}}
    ids = list(evolution.population)
    for index, key in enumerate(ids[:len(ids) // 2]):
        genome = copy.deepcopy(source)
        genome.key, genome.fitness = key, None
        if expanding:
            # Hidden IDs from the old genome can overlap new output IDs.
            for old, new in remap.items():
                gene = genome.nodes.pop(old)
                gene.key = new
                genome.nodes[new] = gene
            connections = {}
            for connection in genome.connections.values():
                connection.key = tuple(remap.get(node, node) for node in connection.key)
                connections[connection.key] = connection
            genome.connections = connections
            for node in [2, 3]:
                # Duplicate the shared input generator so all channel weights
                # retain the source behavior before each branch evolves alone.
                gene = copy.deepcopy(genome.nodes[0])
                gene.key = node
                genome.nodes[node] = gene
                incoming = [c for c in list(genome.connections.values()) if c.key[1] == 0]
                for original_connection in incoming:
                    connection = copy.deepcopy(original_connection)
                    connection.key = (connection.key[0], node)
                    genome.connections[connection.key] = connection
        for connection in genome.connections.values():
            connection.innovation = tracker.get_innovation_number(*connection.key, "initial_connection")
        if index:
            for _ in range(1 if index < len(ids) // 4 else 3):
                genome.mutate(gc)
        evolution.population[key] = genome
    evolution.species = evolution.config.species_set_type(evolution.config.species_set_config, evolution.reporters)
    evolution.species.speciate(evolution.config, evolution.population, evolution.generation)


class BatchEvaluator(neat.reporting.BaseReporter):
    def __init__(self, settings, device, output, evolution):
        self.settings, self.device, self.output = settings, device, output
        self.evolution = evolution
        self.substrate = Substrate(device=device, **settings["substrate"])
        self.generation = 0
        self.best_validation = -float("inf")
        self.best_bonus = settings["safety_bonus"]
        self.challenges = self.validation_challenges = None
        if settings["safety_bonus"] or settings["safety_pretrain"]:
            common = {"per_action": settings["challenge_per_action"], "body_mode": settings["body_mode"],
                      "device": device, "window": settings["substrate"]["window"]}
            self.challenges = obstacle_challenges(settings["seed"] + 30000, **common)
            self.validation_challenges = obstacle_challenges(settings["seed"] + 40000, **common)
        champion = output / "champion.pkl"
        if champion.exists():
            metadata = load_artifact(champion)["metadata"]
            self.best_validation = metadata["validation_fitness"]
            self.best_bonus = metadata.get("effective_safety_bonus", settings["safety_bonus"])

    def start_generation(self, generation):
        self.generation = generation

    def __call__(self, genomes, config):
        settings = self.settings
        bonus = settings["pretrain_bonus"] if self.generation < settings["safety_pretrain"] else settings["safety_bonus"]
        if bonus != self.best_bonus:
            self.best_validation, self.best_bonus = -float("inf"), bonus
            # Fitness scales differ across curriculum phases. Previous species
            # records must not make improvements on the new objective stagnant.
            for species in self.evolution.species.species.values():
                species.fitness_history.clear()
                species.last_improved = self.generation
                species.fitness = species.adjusted_fitness = None
            self.evolution.best_genome = None
        if self.device.type == "cuda":
            torch.cuda.reset_peak_memory_stats(self.device)
        synchronize(self.device)
        start = time.perf_counter()
        policy = self.substrate.build([g for _, g in genomes], config)
        synchronize(self.device)
        decode_seconds = time.perf_counter() - start
        seeds = seed_set(settings["seed"], settings["games"], 0, self.generation)
        rollout_settings = {key: settings[key] for key in ["starvation", "body_mode", "collision_penalty", "starvation_penalty"]}
        result = rollout(policy, settings["size"], seeds, settings["max_steps"], **rollout_settings)
        fitness = result.fitness.reshape(len(genomes), -1).mean(1)
        accuracy = (challenge_accuracy(policy, self.challenges) if self.challenges is not None else fitness * 0)
        safety_reward = (challenge_margin(policy, self.challenges)
                         if settings["challenge_margin"] and self.challenges is not None else accuracy)
        fitness += bonus * safety_reward
        foods = result.scores.reshape(len(genomes), -1).mean(1)
        for (_, genome), value in zip(genomes, fitness):
            genome.fitness = float(value)
        indices = (-fitness).argsort(kind="stable")[:settings["validation_candidates"]].copy()
        candidate_policy = Policy(policy.input_weights[indices], policy.output_weights[indices],
                                  policy.skip_weights[indices] if policy.skip_weights is not None else None)
        validation_seeds = seed_set(settings["seed"], settings["validation_games"], 1)
        validation = rollout(candidate_policy, settings["size"], validation_seeds, settings["max_steps"],
                             **rollout_settings)
        validation_scores = validation.fitness.reshape(len(indices), -1).mean(1)
        validation_accuracy = (challenge_accuracy(candidate_policy, self.validation_challenges)
                               if self.validation_challenges is not None else validation_scores * 0)
        validation_reward = (challenge_margin(candidate_policy, self.validation_challenges)
                             if settings["challenge_margin"] and self.validation_challenges is not None
                             else validation_accuracy)
        validation_scores += bonus * validation_reward
        validated_index = int(validation_scores.argmax())
        best_index = int(indices[validated_index])
        candidate = genomes[best_index][1]
        validation_fitness = float(validation_scores[validated_index])
        metadata = {"size": settings["size"], "generation": self.generation,
                    "seed": settings["seed"], "training_fitness": float(fitness[best_index]),
                    "validation_fitness": validation_fitness,
                    "validation_foods": float(validation.scores.reshape(len(indices), -1)[validated_index].mean()),
                    "validation_avoidable_collision_rate": float(validation.avoidable_collisions.reshape(len(indices), -1)[validated_index].mean()),
                    "validation_obstacle_accuracy": float(validation_accuracy[validated_index]),
                    "effective_safety_bonus": bonus,
                    "validation_seeds": validation_seeds, "training_settings": settings}
        save_artifact(self.output / "latest.pkl", candidate, config, settings["substrate"], metadata)
        if validation_fitness > self.best_validation:
            self.best_validation = validation_fitness
            save_artifact(self.output / "champion.pkl", candidate, config, settings["substrate"], metadata)
        synchronize(self.device)
        row = {"generation": self.generation, "device": str(self.device), "population": len(genomes),
               "mean_foods": float(foods.mean()), "best_foods": float(foods.max()),
               "best_fitness": float(fitness.max()), "validation_foods": metadata["validation_foods"],
               "candidate_training_foods": float(foods[best_index]),
               "candidate_training_fitness": float(fitness[best_index]),
               "champion_validation_fitness": self.best_validation,
               "decode_seconds": decode_seconds, "rollout_seconds": result.seconds,
               "seconds": time.perf_counter() - start,
               "truncated_games": int(result.truncated.sum()),
               "avoidable_collision_rate": float(result.avoidable_collisions.mean()),
               "validation_avoidable_collision_rate": metadata["validation_avoidable_collision_rate"],
               "validation_obstacle_accuracy": metadata["validation_obstacle_accuracy"],
               "effective_safety_bonus": bonus,
               "best_obstacle_accuracy": float(accuracy.max()),
               "genome_nodes": len(candidate.nodes),
               "enabled_cppn_links": sum(c.enabled for c in candidate.connections.values()),
               "peak_gpu_memory_mib": (torch.cuda.max_memory_allocated(self.device) / 2**20
                                       if self.device.type == "cuda" else 0)}
        with (self.output / "metrics.jsonl").open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(row) + "\n")
        print(f"gen {self.generation:4d} | foods mean {row['mean_foods']:.3f}, "
              f"best {row['best_foods']:.3f}, validation {row['validation_foods']:.3f} | "
              f"{row['seconds']:.2f}s ({self.device})", flush=True)


def restore_population(path):
    # neat-python 1.1.0's Population constructor reseeds random during restore.
    # Reinstate the checkpoint RNG afterward to preserve uninterrupted evolution.
    population = neat.Checkpointer.restore_checkpoint(str(path))
    with gzip.open(path, "rb") as stream:
        _, _, _, _, rng_state = pickle.load(stream)
    random.setstate(rng_state)
    return population


class Checkpointer(neat.Checkpointer):
    def __init__(self, interval, output, settings):
        super().__init__(interval, filename_prefix=str(output / "neat-checkpoint-"))
        self.output, self.settings = output, settings

    def save_checkpoint(self, config, population, species_set, generation):
        # Reporters hold device tensors and CLI-local classes; they are runtime state.
        # Population restores its reporter set, so persist a standard empty one.
        reporters = species_set.reporters
        species_set.reporters = neat.reporting.ReporterSet()
        try:
            with preserve_node_counter(config), preserve_counter(species_set, "indexer"):
                super().save_checkpoint(config, population, species_set, generation)
        finally:
            species_set.reporters = reporters
        path = self.output / f"neat-checkpoint-{generation}"
        snapshot = Path(str(path) + ".champion.pkl")
        shutil.copyfile(self.output / "champion.pkl", snapshot)
        state = {"version": 1, "generation": generation, "settings": self.settings,
                 "checkpoint_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                 "champion_sha256": hashlib.sha256(snapshot.read_bytes()).hexdigest(),
                 "metrics": (self.output / "metrics.jsonl").read_text(encoding="utf-8")}
        state_path = Path(str(path) + ".state.json")
        temporary = Path(str(state_path) + ".tmp")
        temporary.write_text(json.dumps(state, indent=2), encoding="utf-8")
        temporary.replace(state_path)


def recover_run(resume, output, settings):
    resume = Path(resume)
    if resume.resolve().parent != output.resolve():
        raise ValueError("Checkpoint must belong to the original output directory")
    state_path = Path(str(resume) + ".state.json")
    snapshot_path = Path(str(resume) + ".champion.pkl")
    if not state_path.exists() or not snapshot_path.exists():
        raise ValueError("Checkpoint recovery snapshot is incomplete")
    state = json.loads(state_path.read_text(encoding="utf-8"))
    if state.get("version") != 1 or normalized_settings(state["settings"]) != settings:
        raise ValueError("Checkpoint experiment settings differ from the run")
    if (hashlib.sha256(resume.read_bytes()).hexdigest() != state["checkpoint_sha256"] or
            hashlib.sha256(snapshot_path.read_bytes()).hexdigest() != state["champion_sha256"]):
        raise ValueError("Checkpoint or champion snapshot does not match its recovery state")
    evolution = restore_population(resume)
    if evolution.generation != state["generation"]:
        raise ValueError("Checkpoint generation differs from its recovery state")
    metrics = output / "metrics.jsonl"
    previous = metrics.read_text(encoding="utf-8") if metrics.exists() else ""
    if previous != state["metrics"]:
        (output / f"metrics.before-resume-{time.time_ns()}.jsonl").write_text(previous, encoding="utf-8")
    metrics.write_text(state["metrics"], encoding="utf-8")
    shutil.copyfile(snapshot_path, output / "champion.pkl")
    return evolution


def run_training(generations=50, population=64, games=8, seed=42, size=10, max_steps=None,
                 device="auto", output="runs/default", checkpoint_every=10,
                 resume=None, starvation=None, threshold=0.2, max_weight=3.0,
                 body_mode="tail", collision_penalty=2., starvation_penalty=1.,
                 validation_candidates=4, validation_games=32, warm_start=None,
                 safety_bonus=4., challenge_per_action=32, safety_pretrain=0, pretrain_bonus=40.,
                 challenge_margin=False, mutation_scale=1., channel_cppn=False, local_skip=False):
    if generations < 1 or population < 4 or games < 1 or seed < 0 or size < 3 or checkpoint_every < 1:
        raise ValueError("Require generations/games/checkpoint interval >= 1, population >= 4, size >= 3, seed >= 0")
    if (max_steps is not None and max_steps < 1) or (starvation is not None and starvation < 1):
        raise ValueError("Step and starvation limits must be positive")
    if (body_mode not in {"binary", "tail"} or collision_penalty < 0 or starvation_penalty < 0
            or validation_candidates < 1 or validation_games < 2 or safety_bonus < 0 or challenge_per_action < 1
            or safety_pretrain < 0 or pretrain_bonus < 0 or mutation_scale <= 0):
        raise ValueError("Require valid body mode, nonnegative penalties, positive candidates and validation_games >= 2")
    device = resolve_device(device)
    if local_skip and not channel_cppn:
        raise ValueError("--local-skip requires --channel-cppn")
    # Validate decode settings before creating run files.
    Substrate(device=device, threshold=threshold, max_weight=max_weight, local_skip=local_skip)
    output = Path(output)
    manifest = output / "run.json"
    if resume:
        if not manifest.exists():
            raise ValueError("Resume requires the original output directory")
        warm_start_info = json.loads(manifest.read_text())["settings"].get("warm_start")
        if warm_start is not None and (warm_start_info is None or str(warm_start) != warm_start_info["artifact"]):
            raise ValueError("A different warm-start source cannot be applied to a resumed run")
    else:
        warm_start_info = ({"artifact": str(warm_start),
                            "sha256": hashlib.sha256(Path(warm_start).read_bytes()).hexdigest()}
                           if warm_start is not None else None)
    settings = {"population": population, "games": games, "seed": seed, "size": size,
                "max_steps": max_steps, "starvation": starvation,
                "body_mode": body_mode, "collision_penalty": collision_penalty,
                "starvation_penalty": starvation_penalty, "validation_candidates": validation_candidates,
                "validation_games": validation_games,
                "safety_bonus": safety_bonus, "challenge_per_action": challenge_per_action,
                "safety_pretrain": safety_pretrain, "pretrain_bonus": pretrain_bonus,
                "challenge_margin": challenge_margin,
                "mutation_scale": mutation_scale,
                "channel_cppn": channel_cppn,
                "warm_start": warm_start_info,
                "substrate": {"window": 11, "threshold": threshold, "max_weight": max_weight}}
    if local_skip:
        settings["substrate"]["local_skip"] = True
    if resume:
        if not manifest.exists() or normalized_settings(json.loads(manifest.read_text())["settings"]) != settings:
            raise ValueError("Resume requires the original output directory and identical experiment settings")
        evolution = recover_run(resume, output, settings)
        if evolution.config.pop_size != population or evolution.config.seed != seed:
            raise ValueError("Checkpoint population/seed differs from the run settings")
    else:
        if manifest.exists():
            raise ValueError("Output already contains a run; choose a new --output or use --resume")
        evolution = neat.Population(load_config(population, seed, mutation_scale, channel_cppn))
        if warm_start is not None:
            initialize_from_artifact(evolution, warm_start)
        output.mkdir(parents=True, exist_ok=True)
        manifest.write_text(json.dumps({"settings": settings, "torch": torch.__version__,
                                       "cuda": torch.version.cuda, "device": str(device)}, indent=2), encoding="utf-8")
    evaluator = BatchEvaluator(settings, device, output, evolution)
    evolution.add_reporter(evaluator)
    checkpointer = Checkpointer(checkpoint_every, output, settings)
    checkpointer.last_generation_checkpoint = evolution.generation
    evolution.add_reporter(checkpointer)
    evolution.run(evaluator, generations)
    if checkpointer.last_generation_checkpoint != evolution.generation:
        checkpointer.save_checkpoint(evolution.config, evolution.population, evolution.species, evolution.generation)
    return output / "champion.pkl"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--generations", type=int, default=50)
    parser.add_argument("--population", type=int, default=64)
    parser.add_argument("--games", type=int, default=8)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--board-size", dest="size", type=int, default=10)
    parser.add_argument("--max-steps", type=int)
    parser.add_argument("--starvation", type=int)
    parser.add_argument("--device", choices=["auto", "cpu", "cuda"], default="auto")
    parser.add_argument("--output", type=Path, default=Path("runs/default"))
    parser.add_argument("--checkpoint-every", type=int, default=10)
    parser.add_argument("--resume", type=Path)
    parser.add_argument("--threshold", type=float, default=0.2)
    parser.add_argument("--max-weight", type=float, default=3.0)
    parser.add_argument("--body-mode", choices=["binary", "tail"], default="tail")
    parser.add_argument("--collision-penalty", type=float, default=2.)
    parser.add_argument("--starvation-penalty", type=float, default=1.)
    parser.add_argument("--validation-candidates", type=int, default=4)
    parser.add_argument("--validation-games", type=int, default=32)
    parser.add_argument("--warm-start", type=Path, help="Seed part of a fresh population with an evolved CPPN")
    parser.add_argument("--safety-bonus", type=float, default=4., help="Evolution fitness bonus for local obstacle challenges")
    parser.add_argument("--challenge-per-action", type=int, default=32)
    parser.add_argument("--safety-pretrain", type=int, default=0, help="Initial generations emphasizing obstacle accuracy")
    parser.add_argument("--pretrain-bonus", type=float, default=40.)
    parser.add_argument("--challenge-margin", action="store_true", help="Use continuous score margins for obstacle fitness")
    parser.add_argument("--mutation-scale", type=float, default=1., help="Scale weight/bias/response mutation steps (e.g. 0.2 for refinement)")
    parser.add_argument("--channel-cppn", action="store_true", help="Evolve separate food/body/wall input-weight CPPN outputs")
    parser.add_argument("--local-skip", action="store_true", help="Evolve direct adjacent body/wall inputs; requires --channel-cppn")
    args = parser.parse_args()
    try:
        champion = run_training(**vars(args))
    except ValueError as error:
        parser.error(str(error))
    print(f"Saved champion: {champion}")


if __name__ == "__main__":
    main()

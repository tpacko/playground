import json
import subprocess
import sys
from pathlib import Path

import neat
import numpy as np
import pytest
import torch

from experiment import rollout, random_baseline, save_artifact, load_artifact, resolve_device
from hyperneat.substrate import Substrate
from train import load_config, run_training, restore_population, initialize_from_artifact
from evaluate import transfer_report, main as evaluate_main


def test_rollout_repeats_seeds_per_genome_and_marks_truncation():
    config = load_config(population=4, seed=12)
    genomes = list(neat.Population(config).population.values())
    policy = Substrate().build([genomes[0], genomes[0]], config)
    result = rollout(policy, size=10, seeds=[41, 42], max_steps=2)
    np.testing.assert_array_equal(result.scores[:2], result.scores[2:])
    np.testing.assert_array_equal(result.steps, [2, 2, 2, 2])
    assert result.truncated.all()


def test_random_baseline_is_repeatable():
    a = random_baseline(10, [8, 9, 10], max_steps=100, action_seed=90)
    b = random_baseline(10, [8, 9, 10], max_steps=100, action_seed=90)
    np.testing.assert_array_equal(a.scores, b.scores)
    np.testing.assert_array_equal(a.steps, b.steps)


def test_artifact_roundtrip_keeps_genome_and_decode_settings(tmp_path):
    config = load_config(population=4, seed=21)
    genome = next(iter(neat.Population(config).population.values()))
    path = tmp_path / "agent.pkl"
    save_artifact(path, genome, config, {"window": 11, "threshold": 0.35, "max_weight": 2}, {"size": 10})
    artifact = load_artifact(path)
    policy_a = Substrate(threshold=0.35, max_weight=2).build([genome], config)
    policy_b = Substrate(**artifact["substrate"]).build([artifact["genome"]], artifact["config"])
    torch.testing.assert_close(policy_a.input_weights, policy_b.input_weights)
    torch.testing.assert_close(policy_a.output_weights, policy_b.output_weights)


def test_training_and_transfer_write_complete_reports(tmp_path):
    artifact = run_training(generations=2, population=4, games=2, seed=33,
                            size=6, max_steps=20, device="cpu", output=tmp_path, checkpoint_every=1)
    assert artifact.exists()
    assert load_artifact(artifact)["metadata"]["training_settings"]["max_steps"] == 20
    assert load_artifact(artifact)["metadata"]["training_settings"]["games"] == 2
    history = [json.loads(row) for row in (tmp_path / "metrics.jsonl").read_text().splitlines()]
    assert [row["generation"] for row in history] == [0, 1]
    assert all(row["device"] == "cpu" and row["seconds"] > 0 for row in history)
    assert list(tmp_path.glob("neat-checkpoint-*"))
    report = transfer_report(artifact, sizes=[6, 10], games=3, seed=123, max_steps=20, device="cpu")
    assert [row["size"] for row in report["boards"]] == [6, 10]
    assert all(len(row["agent_scores"]) == 3 and len(row["random_scores"]) == 3 for row in report["boards"])
    assert all("paired_food_difference" in row for row in report["boards"])


def test_resume_continues_generation_and_preserves_settings(tmp_path):
    run_training(generations=1, population=4, games=2, seed=33, size=6,
                 max_steps=20, device="cpu", output=tmp_path, checkpoint_every=1)
    checkpoint = next(tmp_path.glob("neat-checkpoint-*"))
    run_training(generations=1, population=4, games=2, seed=33, size=6,
                 max_steps=20, device="cpu", output=tmp_path, checkpoint_every=1, resume=checkpoint)
    history = [json.loads(row) for row in (tmp_path / "metrics.jsonl").read_text().splitlines()]
    assert [row["generation"] for row in history] == [0, 1]


@pytest.mark.parametrize("staged", [False, True])
def test_resume_matches_uninterrupted_evolution(tmp_path, staged):
    settings = dict(population=8, games=2, seed=37, size=6, max_steps=20,
                    device="cpu", checkpoint_every=1)
    if staged:
        settings.update(safety_pretrain=1, pretrain_bonus=40, challenge_per_action=4,
                        challenge_margin=True, mutation_scale=.2, channel_cppn=True, local_skip=True)
    full = tmp_path / "full"
    split = tmp_path / "split"
    run_training(generations=3, output=full, **settings)
    run_training(generations=1, output=split, **settings)
    run_training(generations=2, output=split, resume=split / "neat-checkpoint-1", **settings)
    a = neat.Checkpointer.restore_checkpoint(str(full / "neat-checkpoint-3"))
    b = neat.Checkpointer.restore_checkpoint(str(split / "neat-checkpoint-3"))
    assert {key: str(genome) for key, genome in a.population.items()} == {
        key: str(genome) for key, genome in b.population.items()}
    assert next(a.species.indexer) == next(b.species.indexer)


def test_cli_checkpoint_loads_without_main_module_reporters(tmp_path):
    command = [sys.executable, str(Path(__file__).parents[1] / "train.py"),
               "--generations", "1", "--population", "4", "--games", "2",
               "--board-size", "6", "--max-steps", "20", "--device", "cpu", "--output", str(tmp_path)]
    result = subprocess.run(command, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    restored = restore_population(tmp_path / "neat-checkpoint-1")
    assert restored.generation == 1


def test_resume_recovers_interruption_and_restores_checkpoint_champion(tmp_path):
    settings = dict(population=4, games=2, seed=33, size=6, max_steps=20,
                    device="cpu", output=tmp_path, checkpoint_every=1)
    run_training(generations=2, **settings)
    champion_path = tmp_path / "champion.pkl"
    future = load_artifact(champion_path)
    future["metadata"]["validation_fitness"] = 999
    save_artifact(champion_path, future["genome"], future["config"], future["substrate"], future["metadata"])
    run_training(generations=1, resume=tmp_path / "neat-checkpoint-1", **settings)
    history = [json.loads(row) for row in (tmp_path / "metrics.jsonl").read_text().splitlines()]
    assert [row["generation"] for row in history] == [0, 1]
    assert load_artifact(champion_path)["metadata"]["validation_fitness"] != 999
    assert list(tmp_path.glob("metrics.before-resume-*.jsonl"))


def test_resume_rejects_checkpoint_from_another_experiment(tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    settings = dict(generations=1, population=4, games=2, seed=33,
                    max_steps=20, device="cpu", checkpoint_every=1)
    run_training(size=6, output=a, **settings)
    run_training(size=7, output=b, **settings)
    with pytest.raises(ValueError, match="settings|original"):
        run_training(size=6, output=a, resume=b / "neat-checkpoint-1", **settings)


@pytest.mark.parametrize("kwargs", [{"generations": 0}, {"population": 1}, {"games": 0}, {"max_steps": 0}])
def test_training_rejects_invalid_limits(tmp_path, kwargs):
    with pytest.raises(ValueError):
        run_training(output=tmp_path, **kwargs)


def test_explicit_cpu_and_bad_device():
    assert resolve_device("cpu") == torch.device("cpu")
    with pytest.raises(ValueError):
        resolve_device("potato")


def test_mutation_scale_preserves_rates_and_changes_only_step_sizes():
    base = load_config().genome_config
    scaled = load_config(mutation_scale=.2).genome_config
    for key in ["weight_mutate_power", "bias_mutate_power", "response_mutate_power"]:
        assert getattr(scaled, key) == pytest.approx(.2 * getattr(base, key))
    assert scaled.weight_mutate_rate == base.weight_mutate_rate
    assert scaled.node_add_prob == base.node_add_prob


def test_ascii_replay_cli_honors_starvation(tmp_path, monkeypatch, capsys):
    config = load_config(population=4, seed=42)
    genome = next(iter(neat.Population(config).population.values()))
    for node in genome.nodes.values():
        node.activation, node.bias = "identity", 0
    for connection in genome.connections.values():
        connection.weight = 0
    path = tmp_path / "straight.pkl"
    save_artifact(path, genome, config, {"window": 11, "threshold": 0.2, "max_weight": 3}, {})
    monkeypatch.setattr("sys.argv", ["evaluate.py", str(path), "--replay", "--seed", "42", "--starvation", "1"])
    evaluate_main()
    assert "steps=1," in capsys.readouterr().out


def test_ascii_replay_cli_rejects_zero_budget(monkeypatch):
    monkeypatch.setattr("sys.argv", ["evaluate.py", "unused.pkl", "--replay", "--max-steps", "0"])
    with pytest.raises(SystemExit) as error:
        evaluate_main()
    assert error.value.code == 2


def test_collision_penalty_does_not_override_network_actions():
    from hyperneat.substrate import Policy
    # A zero policy always goes straight, including straight into a wall.
    policy = Policy(torch.zeros(1, 363, 121), torch.zeros(1, 121, 3))
    result = rollout(policy, size=10, seeds=[42], collision_penalty=2)
    assert result.steps.tolist() == [5]
    assert result.avoidable_collisions.tolist() == [True]
    assert result.wall_collisions.tolist() == [True]
    assert result.self_collisions.tolist() == [False]
    assert result.fitness[0] < -1.9


def test_learned_safety_settings_persist_and_evaluate_without_filtering(tmp_path):
    artifact = run_training(generations=1, population=4, games=2, size=6, max_steps=20,
                            device="cpu", output=tmp_path, body_mode="tail",
                            collision_penalty=2, starvation_penalty=1, validation_candidates=3)
    settings = load_artifact(artifact)["metadata"]["training_settings"]
    assert settings["body_mode"] == "tail"
    assert settings["collision_penalty"] == 2
    report = transfer_report(artifact, sizes=[6], games=3, max_steps=20, device="cpu")
    assert report["controller"] == "raw evolved policy"
    assert "agent_avoidable_collisions" in report["boards"][0]


def test_legacy_checkpoint_settings_can_resume(tmp_path):
    settings = dict(population=4, games=2, seed=33, size=6, max_steps=20,
                    device="cpu", output=tmp_path, body_mode="binary", collision_penalty=0,
                    starvation_penalty=0, validation_candidates=1, validation_games=16)
    settings.update(safety_bonus=0, challenge_per_action=32)
    run_training(generations=1, **settings)
    manifest_path = tmp_path / "run.json"
    state_path = tmp_path / "neat-checkpoint-1.state.json"
    for path in [manifest_path, state_path]:
        data = json.loads(path.read_text())
        for key in ["body_mode", "collision_penalty", "starvation_penalty", "validation_candidates", "validation_games",
                    "safety_bonus", "challenge_per_action"]:
            del data["settings"][key]
        path.write_text(json.dumps(data))
    run_training(generations=1, resume=tmp_path / "neat-checkpoint-1", **settings)
    assert restore_population(tmp_path / "neat-checkpoint-2").generation == 2


def test_warm_start_keeps_learned_policy_and_remaps_innovations(tmp_path):
    config = load_config(population=4, seed=42)
    original = next(iter(neat.Population(config).population.values()))
    original.mutate_add_node(config.genome_config)
    path = tmp_path / "seed.pkl"
    save_artifact(path, original, config, {"window": 11, "threshold": .2, "max_weight": 3}, {})
    evolution = neat.Population(load_config(population=8, seed=56))
    initialize_from_artifact(evolution, path)
    first = next(iter(evolution.population.values()))
    expected = Substrate().build([original], config)
    actual = Substrate().build([first], evolution.config)
    torch.testing.assert_close(expected.input_weights, actual.input_weights)
    torch.testing.assert_close(expected.output_weights, actual.output_weights)
    innovations = {}
    for genome in evolution.population.values():
        for connection in genome.connections.values():
            previous = innovations.setdefault(connection.innovation, connection.key)
            assert previous == connection.key


def test_channel_cppn_warm_start_preserves_all_weights_with_overlapping_hidden_ids(tmp_path, monkeypatch):
    config = load_config(population=4, seed=42)
    original = next(iter(neat.Population(config).population.values()))
    # Exercise hidden IDs overlapping the expanded output interface.
    original.mutate_add_node(config.genome_config)
    monkeypatch.setattr(neat.DefaultGenome, "mutate", lambda *_: None)
    path = tmp_path / "seed.pkl"
    save_artifact(path, original, config, {"window": 11, "threshold": .2, "max_weight": 3}, {})
    evolution = neat.Population(load_config(population=8, seed=56, channel_cppn=True))
    initialize_from_artifact(evolution, path)
    first = next(iter(evolution.population.values()))
    expected = Substrate().build([original], config)
    actual = Substrate().build([first], evolution.config)
    torch.testing.assert_close(expected.input_weights, actual.input_weights)
    torch.testing.assert_close(expected.output_weights, actual.output_weights)
    assert first.nodes[2].activation == first.nodes[3].activation == first.nodes[0].activation
    for clone in list(evolution.population.values())[:4]:
        assert set(clone.nodes) == set(first.nodes)
        assert {key: connection.innovation for key, connection in clone.connections.items()} == {
            key: connection.innovation for key, connection in first.connections.items()}


def test_warm_start_checkpoint_resumes_after_source_moves(tmp_path):
    config = load_config(population=4, seed=42)
    genome = next(iter(neat.Population(config).population.values()))
    source = tmp_path / "source.pkl"
    save_artifact(source, genome, config, {"window": 11, "threshold": .2, "max_weight": 3}, {})
    output = tmp_path / "run"
    settings = dict(population=4, games=2, size=6, max_steps=20, device="cpu", output=output,
                    mutation_scale=.2, challenge_margin=True)
    run_training(generations=1, warm_start=source, **settings)
    source.rename(tmp_path / "moved.pkl")
    run_training(generations=1, resume=output / "neat-checkpoint-1", **settings)
    restored = restore_population(output / "neat-checkpoint-2")
    assert restored.generation == 2
    assert restored.config.genome_config.weight_mutate_power == pytest.approx(.1)


def test_safety_pretraining_switches_objective_and_reselects_champion(tmp_path):
    artifact = run_training(generations=2, population=4, games=2, size=6, max_steps=20,
                            device="cpu", output=tmp_path, challenge_per_action=4,
                            safety_bonus=0, safety_pretrain=1, pretrain_bonus=40)
    rows = [json.loads(line) for line in (tmp_path / "metrics.jsonl").read_text().splitlines()]
    assert [row["effective_safety_bonus"] for row in rows] == [40, 0]
    assert load_artifact(artifact)["metadata"]["effective_safety_bonus"] == 0
    population = restore_population(tmp_path / "neat-checkpoint-2")
    assert all(len(species.fitness_history) <= 1 for species in population.species.species.values())
    assert all(species.last_improved >= 1 for species in population.species.species.values())

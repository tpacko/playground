"""Shared rollout and portable experiment artifacts (load only trusted pickle files)."""

from dataclasses import dataclass
from contextlib import contextmanager
from itertools import count
from pathlib import Path
import pickle
import time

import numpy as np
import torch

from snake.env import SnakeBatch


def resolve_device(name="auto"):
    if name not in {"auto", "cpu", "cuda"}:
        raise ValueError("Device must be auto, cpu or cuda")
    if name == "auto":
        name = "cuda" if torch.cuda.is_available() else "cpu"
    if name == "cuda" and not torch.cuda.is_available():
        raise ValueError("CUDA is unavailable; use --device cpu")
    # Small CPU tensors suffer from large BLAS thread pools.
    torch.set_num_threads(1)
    return torch.device(name)


def synchronize(device):
    if torch.device(device).type == "cuda":
        torch.cuda.synchronize(device)


def seed_set(seed, count, namespace, generation=0):
    return np.random.SeedSequence([seed, namespace, generation]).generate_state(count).astype(np.int64).tolist()


@dataclass
class Rollout:
    scores: np.ndarray
    fitness: np.ndarray
    steps: np.ndarray
    truncated: np.ndarray
    won: np.ndarray
    seconds: float
    wall_collisions: np.ndarray
    self_collisions: np.ndarray
    avoidable_collisions: np.ndarray
    forced_traps: np.ndarray
    starved: np.ndarray


@torch.no_grad()
def rollout(policy, size, seeds, max_steps=None, device=None, starvation=None,
            shaping=0.05, action_seed=0, window=11, body_mode="binary",
            collision_penalty=0, starvation_penalty=0):
    if not seeds or (max_steps is not None and max_steps <= 0):
        raise ValueError("Require seeds and positive max_steps")
    if policy is not None:
        device = policy.input_weights.device
        population = policy.input_weights.shape[0]
        window = int((policy.input_weights.shape[1] // 3) ** 0.5)
    else:
        population, device = 1, torch.device(device or "cpu")
    env = SnakeBatch(size, list(seeds) * population, device=device, starvation=starvation,
                     window=window, body_mode=body_mode)
    generator = torch.Generator(device=device).manual_seed(action_seed)
    synchronize(device)
    started = time.perf_counter()
    for step in range(max_steps if max_steps is not None else 10 * size * size):
        if step % 16 == 0 and not env.alive.any().item():
            break
        actions = (policy.actions(env.observe()) if policy is not None else
                   torch.randint(0, 3, (len(env.alive),), generator=generator, device=device))
        env.step(actions)
    synchronize(device)
    seconds = time.perf_counter() - started
    return Rollout(env.scores.cpu().numpy(), env.fitness(shaping, collision_penalty, starvation_penalty).cpu().numpy(),
                   env.steps.cpu().numpy(), env.alive.cpu().numpy(), env.won.cpu().numpy(), seconds,
                   env.wall_collision.cpu().numpy(), env.self_collision.cpu().numpy(),
                   env.avoidable_collision.cpu().numpy(), env.forced_trap.cpu().numpy(), env.starved.cpu().numpy())


def random_baseline(size, seeds, max_steps=None, device="cpu", starvation=None, action_seed=0):
    return rollout(None, size, seeds, max_steps, device=device, starvation=starvation, action_seed=action_seed)


@contextmanager
def preserve_counter(holder, attribute):
    # neat-python 1.1.0 __getstate__ consumes counters while pickling.
    counter = getattr(holder, attribute)
    next_value = next(counter) if counter is not None else None
    setattr(holder, attribute, count(next_value) if next_value is not None else None)
    try:
        yield
    finally:
        setattr(holder, attribute, count(next_value) if next_value is not None else None)


def preserve_node_counter(config):
    return preserve_counter(config.genome_config, "node_indexer")


def save_artifact(path, genome, config, substrate, metadata):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    data = {"version": 1, "genome": genome, "config": config,
            "substrate": substrate, "metadata": metadata}
    temporary = path.with_suffix(path.suffix + ".tmp")
    with preserve_node_counter(config), temporary.open("wb") as stream:
        pickle.dump(data, stream, protocol=pickle.HIGHEST_PROTOCOL)
    temporary.replace(path)


def load_artifact(path):
    with Path(path).open("rb") as stream:
        data = pickle.load(stream)
    if data.get("version") != 1:
        raise ValueError("Unsupported artifact version")
    return data

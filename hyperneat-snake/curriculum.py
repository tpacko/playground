"""Balanced local collision challenges used as evolutionary fitness, never control."""

from dataclasses import dataclass

import numpy as np
import torch

from snake.env import SnakeBatch


@dataclass
class Challenges:
    inputs: torch.Tensor
    legal: torch.Tensor
    body: torch.Tensor
    head: torch.Tensor
    heading: torch.Tensor
    food: torch.Tensor


def obstacle_challenges(seed, per_action=32, body_mode="tail", device="cpu", size=10, window=11):
    """Self-avoiding contiguous bodies, one safe move, equal left/straight/right cases."""
    if per_action < 1 or size < 6:
        raise ValueError("Require positive per_action and size >= 6")
    rng = np.random.default_rng(seed)
    directions = [(-1, 0), (0, 1), (1, 0), (0, -1)]
    buckets = [[], [], []]
    for _ in range(200000):
        if all(len(bucket) == per_action for bucket in buckets):
            break
        head = (int(rng.integers(size)), int(rng.integers(size)))
        heading = int(rng.integers(4))
        dy, dx = directions[heading]
        neck = (head[0] - dy, head[1] - dx)
        if not (0 <= neck[0] < size and 0 <= neck[1] < size):
            continue
        path, occupied = [head, neck], {head, neck}
        for _ in range(int(rng.integers(8, min(size * size, 60))) - 2):
            last = path[-1]
            choices = [(last[0] + dy, last[1] + dx) for dy, dx in directions
                       if 0 <= last[0] + dy < size and 0 <= last[1] + dx < size
                       and (last[0] + dy, last[1] + dx) not in occupied]
            if not choices:
                break
            cell = choices[int(rng.integers(len(choices)))]
            path.append(cell)
            occupied.add(cell)
        free = [(y, x) for y in range(size) for x in range(size) if (y, x) not in occupied]
        if not free:
            continue
        food = free[int(rng.integers(len(free)))]
        board = np.zeros((size, size), dtype=np.int32)
        for lifetime, cell in enumerate(reversed(path), 1):
            board[cell] = lifetime
        legal = []
        for action in range(3):
            dy, dx = directions[(heading + action - 1) % 4]
            target = (head[0] + dy, head[1] + dx)
            legal.append(0 <= target[0] < size and 0 <= target[1] < size
                         and board[target] <= int(target != food))
        if sum(legal) != 1:
            continue
        action = legal.index(True)
        if len(buckets[action]) < per_action:
            buckets[action].append((board, head, heading, food, legal))
    else:
        raise RuntimeError("Could not generate a balanced obstacle curriculum")
    scenes = [scene for bucket in buckets for scene in bucket]
    env = SnakeBatch(size, list(range(len(scenes))), device=device, window=window, body_mode=body_mode)
    env.body.copy_(torch.tensor(np.stack([s[0] for s in scenes]), device=device))
    env.head.copy_(torch.tensor([s[1] for s in scenes], device=device))
    env.heading.copy_(torch.tensor([s[2] for s in scenes], device=device))
    env.food.copy_(torch.tensor([s[3] for s in scenes], device=device))
    env.length.copy_((env.body > 0).sum((1, 2)).int())
    return Challenges(env.observe(), torch.tensor([s[4] for s in scenes], device=device),
                      env.body, env.head, env.heading, env.food)


@torch.no_grad()
def challenge_accuracy(policy, challenges):
    population = policy.input_weights.shape[0]
    inputs = challenges.inputs.to(policy.input_weights.device).repeat(population, 1)
    legal = challenges.legal.to(policy.input_weights.device).repeat(population, 1)
    actions = policy.actions(inputs)
    selected = legal.gather(1, actions[:, None]).flatten()
    return selected.float().reshape(population, -1).mean(1).cpu().numpy()


def margin_score(logits, legal):
    """Bounded confidence in the single safe action, used only as fitness.

    Normalize by blocked-score spread, independently of the safe score, so
    increasing the safe score cannot reduce reward. A small temperature floor
    keeps equal blocked scores well-defined and ties continuous.
    Exact ties receive 0.5; improving a losing score yields a continuous signal.
    """
    safe = logits.masked_fill(~legal, -torch.inf).amax(-1)
    blocked = logits.masked_fill(legal, -torch.inf).amax(-1)
    minimum = logits.masked_fill(legal, torch.inf).amin(-1)
    scale = (blocked - minimum).clamp_min(.05)
    # sigmoid avoids cancellation near zero for strongly losing actions.
    return torch.sigmoid((safe - blocked) / scale)


@torch.no_grad()
def challenge_margin(policy, challenges):
    population = policy.input_weights.shape[0]
    inputs = challenges.inputs.to(policy.input_weights.device).repeat(population, 1)
    legal = challenges.legal.to(policy.input_weights.device).repeat(population, 1)
    logits = policy.forward(inputs).logits
    return margin_score(logits, legal).reshape(population, -1).mean(1).cpu().numpy()

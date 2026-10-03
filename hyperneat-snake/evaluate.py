"""Evaluate the identical CPPN on larger boards and replay one game."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch

from experiment import load_artifact, random_baseline, resolve_device, rollout, seed_set
from hyperneat.substrate import Substrate
from snake.env import SnakeBatch


def transfer_report(artifact_path, sizes=(10, 20, 50), games=64, seed=2026,
                    max_steps=None, device="auto", starvation=None):
    if not sizes or any(size < 3 for size in sizes) or games < 2 or seed < 0:
        raise ValueError("Require board sizes >= 3, games >= 2 and seed >= 0")
    if (max_steps is not None and max_steps < 1) or (starvation is not None and starvation < 1):
        raise ValueError("Step and starvation limits must be positive")
    device = resolve_device(device)
    artifact = load_artifact(artifact_path)
    policy = Substrate(device=device, **artifact["substrate"]).build([artifact["genome"]], artifact["config"])
    seeds = seed_set(seed, games, 2)
    report = {"artifact": str(artifact_path), "sha256": hashlib.sha256(Path(artifact_path).read_bytes()).hexdigest(),
              "device": str(device), "games": games, "seed": seed, "seeds": seeds,
              "training": artifact["metadata"], "unchanged_cppn": True, "boards": []}
    report["controller"] = "raw evolved policy"
    body_mode = artifact["metadata"].get("training_settings", {}).get("body_mode", "binary")
    for size in sizes:
        agent = rollout(policy, size, seeds, max_steps, starvation=starvation, body_mode=body_mode)
        baseline = random_baseline(size, seeds, max_steps, device=device,
                                   starvation=starvation, action_seed=seed)
        difference = agent.scores.astype(float) - baseline.scores
        standard_error = float(difference.std(ddof=1) / np.sqrt(games))
        row = {"size": size, "max_steps": max_steps if max_steps is not None else 10 * size * size,
               "starvation": starvation if starvation is not None else 3 * size * size,
               "agent_mean_foods": float(agent.scores.mean()), "random_mean_foods": float(baseline.scores.mean()),
               "paired_food_difference": float(difference.mean()), "difference_standard_error": standard_error,
               "agent_scores": agent.scores.tolist(), "random_scores": baseline.scores.tolist(),
               "agent_mean_steps": float(agent.steps.mean()), "random_mean_steps": float(baseline.steps.mean()),
               "agent_truncated": int(agent.truncated.sum()), "random_truncated": int(baseline.truncated.sum()),
               "agent_wins": int(agent.won.sum()), "agent_seconds": agent.seconds,
               "random_seconds": baseline.seconds}
        row.update(agent_avoidable_collisions=int(agent.avoidable_collisions.sum()),
                   agent_self_collisions=int(agent.self_collisions.sum()),
                   agent_wall_collisions=int(agent.wall_collisions.sum()),
                   agent_forced_traps=int(agent.forced_traps.sum()), agent_starved=int(agent.starved.sum()),
                   random_avoidable_collisions=int(baseline.avoidable_collisions.sum()))
        report["boards"].append(row)
        print(f"{size}x{size}: agent {row['agent_mean_foods']:.3f}, random {row['random_mean_foods']:.3f}, "
              f"difference {row['paired_food_difference']:+.3f} +/- SE {standard_error:.3f}, "
              f"truncated {row['agent_truncated']}/{games}", flush=True)
    return report


@torch.no_grad()
def replay(artifact_path, size=10, seed=42, max_steps=100, device="cpu", every=1, starvation=None):
    if max_steps < 1 or every < 1 or (starvation is not None and starvation < 1):
        raise ValueError("Replay step limits and frame interval must be positive")
    device = resolve_device(device)
    artifact = load_artifact(artifact_path)
    policy = Substrate(device=device, **artifact["substrate"]).build([artifact["genome"]], artifact["config"])
    env = SnakeBatch(size, [seed], device=device, starvation=starvation,
                     window=artifact["substrate"]["window"],
                     body_mode=artifact["metadata"].get("training_settings", {}).get("body_mode", "binary"))
    print(env.render())
    for step in range(max_steps):
        if not env.alive.item():
            break
        env.step(policy.actions(env.observe()))
        if (step + 1) % every == 0 or not env.alive.item():
            print(f"\nstep {step + 1}, food {env.scores.item()}\n{env.render()}")
    print(f"food={env.scores.item()}, steps={env.steps.item()}, "
          f"won={env.won.item()}, truncated={env.alive.item()}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path)
    parser.add_argument("--sizes", type=int, nargs="+", default=[10, 20, 50])
    parser.add_argument("--games", type=int, default=64)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--max-steps", type=int)
    parser.add_argument("--starvation", type=int)
    parser.add_argument("--device", choices=["auto", "cpu", "cuda"], default="auto")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--replay", action="store_true")
    parser.add_argument("--every", type=int, default=1)
    args = parser.parse_args()
    try:
        if args.replay:
            replay(args.artifact, args.sizes[0], args.seed,
                   args.max_steps if args.max_steps is not None else 100,
                   args.device, args.every, args.starvation)
        else:
            report = transfer_report(args.artifact, args.sizes, args.games, args.seed, args.max_steps,
                                     args.device, args.starvation)
            output = args.output or args.artifact.parent / "transfer.json"
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(json.dumps(report, indent=2), encoding="utf-8")
            print(f"Saved report: {output}")
    except ValueError as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()

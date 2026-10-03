# Feasibility assessment

The base experiment is implementable on this machine. Learning quality and
board-size generalization are experimental outcomes, not guaranteed milestones.
The RTX 5070 has 12 GB of VRAM; Python 3.12 and the existing shared conda environment
are suitable. Use the official CUDA 12.8 PyTorch wheels and test a real GPU operation.

## Corrections and decisions

- The dense substrate has 363 inputs, 121 hidden units and 3 outputs:
  **363 x 121 + 121 x 3 = 44,286 queries**, not approximately 14,600.
  At population 128 its float32 weights occupy about 22 MiB. Decode one genome
  at a time across all coordinate pairs to bound temporary memory.
- The network size is independent of the board. Simulation storage and food
  placement cost grow with board area, and a larger starvation budget means
  more steps. Transfer is straightforward to run, but not constant-cost.
- Retain torch on CPU as the fallback. A second NumPy backend would duplicate
  game and decoder logic without improving the research question.
- Use sum aggregation and the exact neat-python scaling/clamping for gauss,
  sin, abs, identity and sigmoid. Validate the decoder against the reference.
- Permit moving into the departing tail when not eating. Keep terminal games
  frozen, finish a completely filled board, and never place food on the body.
- Each genome receives the same per-game seed and deterministic food stream.
  Food positions diverge after snakes occupy different cells; shared seeds are
  common random numbers, not identical trajectories.
- Keep shaping bounded and secondary to food count. Fitness must not reward
  indefinitely circling or accumulating survival time.
- Measure training against random relative actions on held-out seeds. A short
  smoke run proves integration, not reliable learning. Save per-generation
  timing, foods, fitness, and separate transfer results.
- Preserve the head-centred rotating 11x11 observation and border compass.
  The controller is reactive: distant body layout is hidden, and it cannot
  guarantee safe endgames on large boards. Memory, explicit compass units or
  ES-HyperNEAT are follow-up changes only if measured results justify them.

## Execution

1. Verify dependencies and GPU support.
2. Test and implement the batched game and observations.
3. Test and implement CPPN decoding and the fixed substrate.
4. Test and implement training, artifact/checkpoint handling, and evaluation.
5. Run the full suite, GPU training, unchanged-genome transfer and ASCII replay.
6. Record measured results and limitations here.

The repository has no initial commit, so implementation stays in the requested
project directory; a git worktree and commit-range review are unavailable.
The existing PLAN.md is the design authority. This assessment records corrections.

Sources: [official PyTorch wheels](https://pytorch.org/get-started/previous-versions/),
[NEAT configuration](https://neat-python.readthedocs.io/en/latest/config_file.html),
and the installed neat-python 1.1.0 activation and feed-forward implementations.

## Measured verification (2026-10-03)

- Installed torch 2.10.0+cu128 in `playground`. CUDA availability, a finite GPU
  matrix product, and CPU/CUDA game and decoder agreement passed on the RTX 5070.
- **50 tests passed**, covering game rules, CPPN reference agreement, artifacts,
  uninterrupted/resumed evolution, interrupted-run recovery, checkpoint
  provenance, cross-process CLI loading, replay limits and Pygame rendering,
  controls and timing. `pip check` found no broken requirements.
- Trained 50 generations with population 64, eight games per genome and seed 42.
  A further generation verified actual CLI checkpoint resume. Initial training
  evaluation averaged **1.32 seconds/generation**, including validation and
  decoding but excluding NEAT reproduction. Peak allocated GPU tensors were
  **32.48 MiB**; total process/context memory is larger. A `nvidia-smi` sample
  during training reported 15% GPU utilization: execution uses CUDA, although
  small kernel launches limit utilization.
- The same saved CPPN was decoded once for transfer evaluation, without
  retraining. On 64 held-out seeds:

| Board | Agent mean foods | Random mean foods | Paired difference standard error |
| --- | ---: | ---: | ---: |
| 10x10 | 5.172 | 0.125 | 0.351 |
| 20x20 | 3.297 | 0.062 | 0.189 |
| 50x50 | 2.328 | 0.094 | 0.096 |

No evaluation games were truncated. Raw scores, budgets, seeds and artifact
SHA-256 are in `runs/validated/transfer.json`. The demonstration agent is
`runs/validated/champion.pkl`. Its portable final checkpoint is
`runs/validated/neat-checkpoint-51` with the two recovery companion files.
Earlier checkpoints created while developing recovery may lack companions;
new runs always create them.

The seed-42 ASCII replay ate six foods and ended after 52 steps; the rendered
Pygame frame was visually inspected. Launch the live viewer with:

```powershell
python play.py runs/validated/champion.pkl
```

This establishes an implemented, functioning experiment with evidence of learning
and transfer for one evolution seed. It does not establish reliable performance
across evolution seeds or an optimal Snake strategy. Recommended follow-ups are
multiple independent training seeds and a handcrafted safety baseline before
changing the controller to add memory or ES-HyperNEAT. The separate game runner
in `play.py` makes future substrate/activation views practical.

## Analytics and learned avoidance update

The requested live analytics are feasible and implemented: actual CPPN DAG,
enabled/disabled genes and parameters, substrate weight maps, observation maps,
hidden activations and raw action scores. The substrate layout stays fixed;
the CPPN topology and generated weights evolve. Three rendered panels were
visually inspected for the bundled champion.

Simply penalizing collisions in the original dense architecture was inadequate.
Food-seeking controllers retained avoidable collisions; stronger safety curricula
tended to circle and starve. We implemented an optional four-output channel CPPN
and local substrate. Food retains the hidden path; six adjacent body/wall cells
feed three action outputs through 18 evolved weights. No weight sign is imposed,
and no action mask, planner or controller override is used. Farther obstacle
cells have zero connections in this mode, limiting trap foresight.

The seed-52 run selected a generation-48 policy with zero avoidable collisions
and 19.75 foods on 64 validation seeds. On 128 separate held-out seeds per board:

| Board | Original foods | New foods | New avoidable collisions | New terminal outcomes |
| --- | ---: | ---: | ---: | --- |
| 10x10 | 5.602 | 19.523 | 0/128 | 128 forced traps |
| 20x20 | 3.359 | 3.180 | 0/128 | 128 starvation |
| 50x50 | 2.320 | 1.242 | 0/128 | 128 starvation |

The original had 128/128 avoidable self-collisions on each board. The new 10x10
agent still has terminal body/wall collisions, but all occurred with no legal
move available. This meets the measured immediate-avoidance objective while
improving 10x10 food collection. It does not establish a safety guarantee or
good larger-board food seeking. The next justified change is mixed-board
training and more distant-food compass cases, followed by wider obstacle
connections or memory for trap planning.

The portable models, parents, complete reports and successful run history are
bundled in [models/](models/README.md). Local run recovery checkpoints remain
under ignored `runs/`. Staged-objective stagnation resets, margin monotonicity,
channel routing, clone ancestry and local-substrate CPU/CUDA compatibility
were covered by regression tests and independent reviews.

Final verification: **79 tests passed**, including CUDA and both substrate modes;
`pip check` found no broken requirements. Default CPU playback also averaged
19.523 foods with zero avoidable collisions on the same 128 10x10 test seeds.
Individual CPU/GPU trajectories can differ when logits are very close. The
successful run was finalized at checkpoint 120; later exploratory metrics and
its later candidate are archived locally. No training process remains running.

# Plan: HyperNEAT Snake

Implementation assessment and corrections are recorded in `FEASIBILITY.md`.
The substrate query count is 44,286; fallback uses CPU torch. Learning and transfer
are measured on held-out seeds. `play.py` supplies the subsequently requested
Pygame viewer; substrate/activation views are future work.

## Context

The repo is a monorepo playground for experiments, one project per top-level folder (see `AGENTS.md`). The first project is a HyperNEAT agent that learns to play Snake. The main experiment is **board-size transfer**: train on a small board (10x10), then run the same evolved CPPN unchanged on 20x20 and 50x50.

Decisions already made with the user:
- **Observation:** head-centred, rotating 11x11 local window plus a food "compass". The snake does not see the whole board.
- **Compute:** torch with CUDA if suitable (the user wants it reusable across later projects), otherwise numpy.

Current environment (checked read-only):
- Conda env `playground`, Python 3.12.15, **no torch or numpy installed**.
- GPU is an NVIDIA RTX 5070 (12 GB, driver 591.86). This is a Blackwell card, so it needs a PyTorch build with CUDA 12.8 or newer. The exact install command must be confirmed in step 0.

## Design

### Game (batched on the GPU)
- Simulate P genomes x G seeds games in parallel as torch tensors. Nothing is looped per game in Python.
- The board is a grid where each body cell stores its remaining lifetime. Each step decrements it, and eating food skips the decrement so the snake grows. This avoids per-snake body lists.
- Walls are padded, with a separate wall channel.
- Starvation limit scaled to board area, so looping forever earns nothing.
- Food placement uses fixed seeds per generation, shared by the whole population, so fitness comparisons are fair.

### Observation
- 3 channels (food, body, wall) over an 11x11 window centred on the head and rotated so the snake faces "up". Rotation is done with precomputed gather index maps, one per heading.
- **Compass:** if the food is outside the window, mark the border cell in the food's direction with a reduced value. This keeps the compass inside the same substrate. If learning stalls, fall back to separate compass neurons.
- Output: 3 relative actions (left, straight, right), placed at x = -1, 0, +1 so the CPPN can find mirror symmetry.

### HyperNEAT
- **Evolution machinery:** reuse `neat-python` (population, speciation, reproduction, genome config) with a custom CPPN activation set (gaussian, sin, abs, identity, sigmoid). Fitness is assigned in a batched `eval_genomes` hook, so the whole generation is evaluated at once. neat-python is not yet verified on this Windows setup.
- **CPPN decoding:** extract each genome's node and connection structure and evaluate it ourselves in torch over all substrate coordinate pairs at once. Do not use `FeedForwardNetwork` per query, which would be far too slow.
- **CPPN inputs:** x1, y1, channel, x2, y2, distance, bias. **Outputs:** input-to-hidden weight and hidden-to-output weight. Weights below a threshold are zeroed and the rest rescaled, as in standard HyperNEAT.
- **Substrate:** input layer (11x11x3), one 11x11 hidden layer, 3 outputs. About 14,600 queries per genome, built once per generation.
- **Policy forward pass:** each genome's substrate becomes dense weight matrices, stacked across the population. The game loop is then just `bmm`. Board size affects only the grid tensors, not the network, which is what makes the 50x50 transfer test cheap.

### Fitness
Start simple: mean foods eaten across games, plus a small approach-to-food shaping term. Adjust only if evolution stalls.

## Planned files

- `README.md` with run commands, and `requirements.txt` (neat-python, numpy, pytest, matplotlib if used for plots; torch is installed separately, see step 0)
- `snake/env.py`: batched GPU snake environment
- `hyperneat/cppn.py`: genome to batched torch CPPN
- `hyperneat/substrate.py`: coordinates and weight building
- `train.py`: NEAT loop with batched evaluation, checkpoints
- `evaluate.py`: transfer test on other board sizes, plus a text/ASCII replay of a game
- `tests/`

Also, when implementation starts, edit the root `AGENTS.md`:
- Add this project to the "Projects" list.
- Change the rule "each project owns its own environment". Heavy shared dependencies (torch) live in the shared conda env `playground`, and projects list only their extra requirements in their own `requirements.txt`.

No existing code to reuse: the repo contains only the PyCharm sample `main.py`.

## Milestones

0. **Environment.** In the `playground` env, install numpy, neat-python, pytest and a CUDA 12.8+ torch build (confirm the right index URL first). Verify `torch.cuda.is_available()` is true and that a GPU matmul runs on the RTX 5070. If CUDA does not work, fall back to numpy or CPU torch.
1. **Environment and game rules** with tests.
2. **CPPN decoding and substrate build**, checked against neat-python.
3. **Training loop**, smoke-tested on 10x10.
4. **Transfer evaluation** on 20x20 and 50x50, plus replay.
5. **Stretch:** a baseline using plain NEAT with a few hand-crafted inputs (wall distance, food direction, body danger), for comparison.

## Verification

- `pytest` covers game rules: wall collision, eating and growing, self-collision, starvation, and determinism for a fixed seed.
- The torch CPPN output matches neat-python's `FeedForwardNetwork` on random genomes and random inputs.
- A short training run (a few generations) beats a random-policy baseline on mean foods eaten.
- Training uses the GPU: check utilisation and time per generation.
- After training on 10x10, run the same genome on 20x20 and 50x50 and record foods eaten, with no retraining.
- Run the replay for a visual sanity check.

## Open risks

- Fracture: a reactive network may plateau. Mitigations are the compass, an ES-HyperNEAT variant, or recurrent connections, but only after the base version works.
- neat-python and the GPU torch install are both unverified on this machine. Step 0 settles them before any other work.

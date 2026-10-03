# Implementation ledger — plan: hyperneat-snake/PLAN.md

Pre-flight: environment -> decoder -> substrate -> rollout -> train/evaluate share
device, channel-major observation order, left/straight/right action order, and
the persisted config/substrate parameters. All consumers must preserve them.

Rulings: query count corrected to 44,286; CPU torch fallback; benchmark learning
instead of assuming a few generations succeed. See FEASIBILITY.md for rationale.
Root AGENTS.md updates are explicitly required by the plan. The user's final
instruction authorizes committing all repository files, including the previously
staged PyCharm files and sample main.py. Ignored training runs and caches stay local.

- Environment: complete. torch 2.10.0+cu128, CUDA 12.8, RTX 5070 matmul verified.
- Game and observations: complete. Rules, rotations, determinism and terminal
  states tested on CPU; CUDA state/observation agreement tested.
- CPPN and substrate: complete. All five activations and mutated topologies
  match neat-python; signed decode, action order and exact ties tested.
- Training/evaluation: complete. Artifact roundtrip, reports, checkpoint resume
  and uninterrupted/resumed population equivalence tested.
- Ruling: neat-python 1.1.0 checkpoint integration must restore RNG after
  Population construction and preserve the node counter around serialization.
  Without this, saving/restoring changes subsequent topology evolution.
- Final review: independent file review complete; unborn git means file review
  replaces a commit-range review.
- Final: fixed interrupted-run recovery and foreign-checkpoint acceptance:
  checkpoint champion/metrics/settings snapshots, provenance/integrity checks,
  archived later metrics, and regression tests RED -> GREEN.
- Final: replay ignores supplied limits regraded Important because it changes
  episode termination; both starvation and zero-budget CLI regressions fixed
  RED -> GREEN. Portable artifacts now include complete training settings.
- Final: fixed CLI-local reporter/device serialization and species counter
  mutation. Cross-process CLI checkpoint loading and all counter equivalence
  regressions RED -> GREEN. Runtime reporters are omitted from checkpoints.
- Additional user scope: Pygame Snake viewer complete. Controller, rendering,
  controls, policy reuse and limits tested; screenshot visually inspected.
- GUI review: independent review found scheduler overshoot loss. Fixed with
  accumulated deadlines and bounded catch-up; 8/30/60-rate tests RED -> GREEN.
- Ruling: reactive observations, random baseline strength, float32 differences
  and occupancy-dependent food streams remain documented experiment limits.
  Wrong assumptions here would overstate scientific conclusions, so no optimal
  play or across-run robustness claims are made. Plain NEAT is still stretch.
- Verification: 50 tests passed including CUDA; pip check clean; GPU training,
  CLI resume, unchanged-genome transfer and ASCII replay complete. See
  FEASIBILITY.md and runs/validated/transfer.json for measured results.
- Additional analytics scope: live observation/hidden/action maps, selected-neuron
  receptive weights, full substrate matrices, direct local weight maps and actual
  CPPN DAG/parameters complete; screenshots visually inspected.
- Learned safety: diagnostic wall/body/avoidable/forced/starvation flags, penalties,
  local tail encoding, top-candidate validation, balanced obstacle curriculum,
  continuous margins, staged objectives and smaller mutation steps implemented.
  Every action remains raw policy argmax. No action filter or planner.
- Ruling: dense safety curricula tended to circle or retain unsafe food seeking.
  Optional four-output channel CPPN and local direct obstacle connections made
  effective evolution possible while retaining the food hidden path.
- Review fixes: objective changes now reset species stagnation history; margin
  normalization excludes the safe score to preserve monotonic improvement;
  expanded warm-start hidden IDs are remapped once to preserve clone ancestry.
  Regression failures were observed before each fix, then passed.
- Independent reviews: analytics, learned safety, curriculum, mutation scaling,
  channel CPPN and local substrate reviewed. Direct-map GUI text overlap fixed.
- Final measured result: the generation-48, seed-52 raw policy averages 19.523 foods
  on 10x10 vs original 5.602 on the same 128 held-out seeds. No avoidable collisions
  on any of 384 games across 10/20/50 boards. All 10x10 endings were forced traps;
  20/50 boards starved. See bundled models and reports for full evidence.
- Recombination probe became unnecessary: the ongoing NEAT run evolved a policy
  meeting the immediate collision goal without manually combining branches.
- Completion: successful history finalized at checkpoint 120, later exploration
  archived locally; bundled generation-48 model matches the verified report.
  CPU held-out 10x10 also yielded 19.523 foods and zero avoidable collisions.
  Final verification: 79 tests including CUDA; dependencies consistent.

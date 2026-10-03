# Bundled evolved controllers

Run from the project directory:

```powershell
python play.py models/champion.pkl --board-size 10 --seed 42 --fps 8 --device cpu --loop
```

The default viewer includes live activations, the evolved CPPN graph and substrate
weights. Tab switches views; click a hidden neuron for its input weights.

## Held-out results

Each controller used the same 128 test seeds per board, separate from training
and validation, with starvation at three board areas and horizon at ten areas.
Selection used validation fitness. Every action was the raw evolved policy's
argmax. No action filtering, planning or forced collision avoidance was used.

| Board | Original mean foods | Champion mean foods | Original avoidable collisions | Champion avoidable collisions |
| --- | ---: | ---: | ---: | ---: |
| 10x10 | 5.602 | 19.523 | 128/128 | 0/128 |
| 20x20 | 3.359 | 3.180 | 128/128 | 0/128 |
| 50x50 | 2.320 | 1.242 | 128/128 | 0/128 |

On 10x10, all champion games eventually ended in a forced trap: none of the
three possible moves was legal. There were 87 body and 41 wall collisions, all
unavoidable at that final step. On larger boards, all champion games starved;
transfer of food seeking is still weak. No games were truncated. These results
show zero **observed** avoidable collisions, not a mathematical safety guarantee
or evidence across independent evolution runs.

The new substrate keeps the 11x11 food channel through the hidden layer and
uses adjacent body/wall cells through 18 evolved direct connections. Farther
obstacle cells have zero connections. All weight signs and action preferences
were learned. The champion's CPPN uses four outputs, seven evolved computational
nodes and eight enabled links, selected at generation 48 of the seed-52 run.
The original controller remains available in `original.pkl`.

`heldout.json` and `original-heldout.json` contain scores, seeds, terminal counts,
budgets and artifact SHA-256. `training-history.jsonl` records the successful
run through checkpoint 120. The bundled champion is that checkpoint's selected
policy. Later exploratory metrics and a later genome are archived in the local
run directory. `cpu-heldout.json` verifies default CPU playback: 19.523 mean
foods and zero avoidable collisions on the same 128 10x10 test seeds. Individual
CPU/GPU trajectories can differ at very close logits. The PNG files show the
three analysis panels of the real champion.
Python pickle artifacts must come from a trusted source.

## Continue evolution

```powershell
python train.py --generations 100 --population 256 --games 16 --seed 53 --device cuda --output runs/continue-local --warm-start models/champion.pkl --validation-candidates 8 --validation-games 64 --safety-bonus 20 --challenge-per-action 64 --challenge-margin --mutation-scale 0.2 --channel-cppn --local-skip --collision-penalty 20
```

This creates a fresh population with the champion and mutations of it plus
random exploration. It may improve or regress; always evaluate the saved result.

## Training recipe and lineage

`food-parent.pkl` is the food-seeking warm-start genome. `local-parent.pkl` is
the exact saved intermediate parent used for the successful run, so neither
local ignored run directories nor their checkpoints are required to retrain.
The successful recipe was:

```powershell
python train.py --generations 120 --population 256 --games 16 --seed 52 --device cuda --output runs/reproduce-local --warm-start models/local-parent.pkl --validation-candidates 8 --validation-games 64 --checkpoint-every 30 --safety-bonus 20 --challenge-per-action 64 --challenge-margin --mutation-scale 0.2 --channel-cppn --local-skip --collision-penalty 20
python evaluate.py runs/reproduce-local/champion.pkl --sizes 10 20 50 --games 128 --device cuda
```

The intermediate parent was selected on validation from a seed-51 run with
`food-parent.pkl`, population 256, 16 games, collision penalty 2, safety bonus 8,
mutation scale 0.4, channel CPPN and local substrate. Its exact artifact is bundled
because the parent was snapshotted while that run continued. Training artifacts
retain the original paths and hashes as provenance; these paths are not required
for playback or a fresh warm start.

Recommended next experiment: mix board sizes during evolution and train on more
distant-food compass cases. That targets the measured larger-board starvation
without adding runtime action overrides. Broader obstacle connectivity or memory
can then be tested for trap planning, using the same collision diagnostics.

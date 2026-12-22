# flood-prep

"Here comes the flood, are you prepared?" A throwaway prototype for game feel:
reshape terrain for 60 s, then watch a river flood (virtual-pipe shallow-water
sim) hit a small town. Score = houses saved.

- `sim.py`: terrain generation, water model, damage, brush. Pure numpy, no pygame
  (the part to port to C++). All physics/gameplay constants are at the top.
- `flood_demo.py`: pygame rendering (surfarray), input, phases, HUD.
- `check_sim.py`: headless acceptance check (no action vs. a scripted levee).

## Run

Requires Python 3.11+, numpy, pygame-ce (`pip install -r requirements.txt`).
The shared `playground` conda env currently has classic pygame 2.6, which also
works (no pygame-ce-only APIs are used).

```
python flood_demo.py                      # play
python check_sim.py                       # sim acceptance check
SDL_VIDEODRIVER=dummy python flood_demo.py --frames 2400 --auto   # headless smoke test
```

Startup takes ~2–3 s: the river is spun up to steady state and the no-action
flood is pre-simulated once to produce the forecast crest height.

## Controls

LMB build (costs earth), RMB dig (gains earth), wheel brush radius 1–6,
SPACE start flood, F 4x fast-forward, H height contours, R reset, ESC quit.

## Scenario notes

The town sits in a shallow basin on the east floodplain. The east bank has a
low spot around row 34 where the river spills first. With no action ~6/11 houses
flood; a ~260 m³ levee along the east bank saves all of them.

# Analytics and learned safety

## Requested outcome

First add an analytical viewer, then improve evolved play. The user explicitly
requires that every action remain the network's choice: no hard-coded collision
mask, planner or controller override. Full-board information must not be fed into
the policy. Unavoidable traps caused by partial observation are acceptable.

## UI

- Preserve the current Pygame game and controls.
- Add a wider analysis panel with clickable tabs: live activations, CPPN graph,
  and substrate weights. Tab cycles views; a compact game-only mode is retained.
- Capture actual policy input, hidden tanh activation and action logits from the
  same forward pass. Live maps refer to the displayed board state; show the last
  action separately to prevent a one-step alignment error.
- The evolved topology is the CPPN DAG, not a tree. Show node ids/activation names,
  signed connection weights and disabled connections. Substrate coordinates are
  fixed; show evolved weight matrices and action-specific 11x11 projections.
- Clicking a hidden neuron shows its three 11x11 input weight maps. Signed maps
  use a fixed bipolar legend, with positive and negative values distinguishable.
- Load existing artifacts without changing their policy. Inspection does not
  mutate the genome, network or simulation.

## Learning improvements (after UI)

- Record wall/body collisions, whether another immediate legal action existed,
  starvation and forced traps. Legal actions are diagnostics/reward labels only.
- Add configurable avoidable-collision and starvation penalties to fitness;
  reward food and retain bounded progress shaping. The network still selects
  its own raw argmax action.
- If needed, distinguish the departing tail in the same local body channel for
  newly trained agents; retain the binary observation for old artifacts.
- Train and validate on multiple common seeds; select several promising
  candidates on validation seeds rather than trusting one noisy training score.
- Add balanced, valid single-safe-move obstacle scenarios as an evolutionary
  objective. Optional continuous logit margins provide feedback before argmax
  changes. Separate training and validation banks; no labels reach playback.
- Measured safety-only curricula circle and starve. Test optional channel CPPN
  outputs: retain seven coordinate inputs but evolve separate food/body/wall
  weight generators plus the shared action-weight generator. Coordinates and
  policy argmax remain unchanged. Warm-start extra generators by duplicating the
  existing input-weight generator to retain all learned weights; random
  population members explore all channels. Preserve
  the original two-output decoder/artifacts and show the actual output graph.
- If dense channel networks remain poor, test an optional local substrate:
  food keeps the evolved hidden path; body/wall cells adjacent left/forward/right
  connect directly to all three action outputs through evolved CPPN weights.
  No weight sign or action preference is imposed. Farther obstacle cells have
  no expressed connections in this mode; it prioritizes immediate decisions
  over trap planning. Show these direct weights in the inspector. Compatibility
  and zero-initial-skip warm starts must preserve old food-only policies.
- Compare the original and improved policies on identical held-out seeds and
  budgets. Report mean food, avoidable collisions, forced traps and starvation.
  Improve the measured agent, without claiming a mathematical collision guarantee.

## Verification

Test trace/action agreement, graph topology/labels, matrix orientation, clickable
selection, rendering, collision classification, fitness, observation compatibility,
raw-action preservation, artifacts/checkpoint resume and end-to-end training.
Inspect actual rendered screenshots. Finish with held-out comparisons and an
independent review. Keep the original trained agent available.

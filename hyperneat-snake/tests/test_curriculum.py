import numpy as np
import torch

from curriculum import obstacle_challenges, challenge_accuracy, margin_score
from hyperneat.substrate import Policy
from snake.env import SnakeBatch


def test_obstacle_challenges_are_repeatable_balanced_and_local():
    a = obstacle_challenges(seed=41, per_action=8, body_mode="tail")
    b = obstacle_challenges(seed=41, per_action=8, body_mode="tail")
    assert a.inputs.shape == (24, 363)
    assert a.legal.shape == (24, 3)
    assert a.legal.sum(1).tolist() == [1] * 24
    assert a.legal.sum(0).tolist() == [8, 8, 8]
    torch.testing.assert_close(a.inputs, b.inputs)
    torch.testing.assert_close(a.legal, b.legal)
    # Ground truth is independently checked by actually applying every candidate
    # action to the serialized valid snake states.
    for action in range(3):
        env = SnakeBatch(10, list(range(24)), body_mode="tail")
        env.body.copy_(a.body)
        env.head.copy_(a.head)
        env.heading.copy_(a.heading)
        env.food.copy_(a.food)
        env.length.copy_((a.body > 0).sum((1, 2)).int())
        env.step(torch.full((24,), action))
        torch.testing.assert_close(env.alive, a.legal[:, action])


def test_challenge_score_measures_raw_policy_without_changing_it():
    challenges = obstacle_challenges(seed=41, per_action=8)
    policy = Policy(torch.zeros(2, 363, 121), torch.zeros(2, 121, 3))
    values = challenge_accuracy(policy, challenges)
    np.testing.assert_allclose(values, [1/3, 1/3])
    assert policy.actions(challenges.inputs.repeat(2, 1)).tolist() == [1] * 48


def test_margin_fitness_distinguishes_improvement_before_action_changes():
    legal = torch.tensor([[True, False, False]])
    weak = margin_score(torch.tensor([[0., 1., -1.]]), legal)
    closer = margin_score(torch.tensor([[.5, 1., -1.]]), legal)
    correct = margin_score(torch.tensor([[2., 1., -1.]]), legal)
    assert 0 <= weak.item() < closer.item() < .5 < correct.item() <= 1
    assert margin_score(torch.zeros(1, 3), legal).item() == .5
    torch.testing.assert_close(correct, margin_score(torch.tensor([[200., 100., -100.]]), legal))
    # Improving the safe score must improve fitness whether it ranks lowest,
    # middle or highest; including it in the denominator violates this.
    scores = [margin_score(torch.tensor([[safe, 1., 0.]]), legal).item()
              for safe in [-10., -5., -1., .5, 1., 2.]]
    assert all(a < b for a, b in zip(scores, scores[1:]))

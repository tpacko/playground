import pytest
import torch

from snake.env import SnakeBatch


def scene(cells, head, heading=0, food=(0, 0), size=6, starvation=100):
    env = SnakeBatch(size, [7], starvation=starvation)
    env.body.zero_()
    for lifetime, (y, x) in enumerate(cells, 1):
        env.body[0, y, x] = lifetime
    env.head[0] = torch.tensor(head)
    env.heading[0] = heading
    env.length[0] = len(cells)
    env.food[0] = torch.tensor(food)
    return env


def test_wall_collision_and_terminal_freeze():
    env = scene([(2, 2), (1, 2), (0, 2)], (0, 2))
    env.step(torch.tensor([1]))
    assert not env.alive.item()
    previous = env.body.clone()
    env.step(torch.tensor([2]))
    assert torch.equal(previous, env.body)
    assert env.steps.item() == 1


def test_eating_grows_and_places_food_on_empty_cell():
    env = scene([(4, 2), (3, 2), (2, 2)], (2, 2), food=(1, 2))
    env.step(torch.tensor([1]))
    assert env.scores.item() == 1
    assert env.length.item() == 4
    assert env.body.count_nonzero().item() == 4
    y, x = env.food[0].tolist()
    assert env.body[0, y, x] == 0
    assert env.hunger.item() == 0


def test_departing_tail_is_safe_but_other_body_is_not():
    cells = [(2, 3), (3, 3), (3, 2), (2, 2)]
    env = scene(cells, (2, 2), heading=1)
    env.step(torch.tensor([1]))
    assert env.alive.item()
    assert env.body.count_nonzero().item() == 4
    env = scene(cells, (2, 2), heading=2)
    env.step(torch.tensor([1]))
    assert not env.alive.item()


def test_starvation_ends_circling():
    env = scene([(4, 2), (3, 2), (2, 2)], (2, 2), starvation=2)
    env.step(torch.tensor([1]))
    assert env.alive.item()
    env.step(torch.tensor([1]))
    assert not env.alive.item()


def test_filling_board_finishes_without_invalid_food():
    cells = [(0, 1), (0, 0), (1, 0), (2, 0), (2, 1), (2, 2), (1, 2), (1, 1)]
    env = scene(cells, (1, 1), food=(0, 2), size=3)
    env.head[0] = torch.tensor([1, 2])
    env.body[0, 1, 1] = 7
    env.body[0, 1, 2] = 8
    env.step(torch.tensor([1]))
    assert env.won.item()
    assert not env.alive.item()
    assert env.length.item() == 9
    assert env.food[0].tolist() == [-1, -1]


@pytest.mark.parametrize("heading,food", [(0, (2, 3)), (1, (3, 4)), (2, (4, 3)), (3, (3, 2))])
def test_observation_rotates_food_to_forward(heading, food):
    env = scene([(3, 3)], (3, 3), heading, food, size=8)
    obs = env.observe().reshape(1, 3, 11, 11)
    assert obs[0, 0, 4, 5] == 1
    assert obs[0, 1, 5, 5] == 1


def test_far_food_compass_and_wall_channel():
    env = scene([(10, 10)], (10, 10), food=(0, 10), size=20)
    obs = env.observe().reshape(1, 3, 11, 11)
    assert obs[0, 0, 0, 5] == 0.5
    assert obs[0, 2].sum() == 0
    env.head[0] = torch.tensor([0, 10])
    assert env.observe().reshape(1, 3, 11, 11)[0, 2, 0, 5] == 1


def test_seeds_repeat_across_population_and_runs():
    a = SnakeBatch(10, [41, 42, 41, 42])
    b = SnakeBatch(10, [41, 42, 41, 42])
    assert torch.equal(a.food[:2], a.food[2:])
    for action in [1, 0, 1, 2, 1, 1]:
        a.step(torch.full((4,), action))
        b.step(torch.full((4,), action))
    assert torch.equal(a.body, b.body)
    assert torch.equal(a.food, b.food)
    assert torch.equal(a.scores, b.scores)


@pytest.mark.parametrize("size,seeds,starvation", [(2, [1], 10), (6, [], 10), (6, [1], 0)])
def test_invalid_environment_settings(size, seeds, starvation):
    with pytest.raises(ValueError):
        SnakeBatch(size, seeds, starvation=starvation)


def test_collision_diagnostics_distinguish_avoidable_from_forced_trap():
    env = scene([(2, 1), (1, 1), (1, 2), (2, 2)], (2, 2), heading=0)
    assert env.legal_actions()[0].tolist() == [True, False, True]
    env.step(torch.tensor([1]))
    assert env.self_collision.item()
    assert env.avoidable_collision.item()
    assert not env.forced_trap.item()
    assert env.fitness(collision_penalty=2).item() == -2
    trapped = scene([(0, 2), (0, 1), (1, 1), (1, 0), (0, 0)], (0, 0), heading=0)
    assert trapped.legal_actions()[0].tolist() == [False, False, False]
    trapped.step(torch.tensor([1]))
    assert trapped.forced_trap.item()
    assert not trapped.avoidable_collision.item()
    assert trapped.fitness(collision_penalty=2).item() == 0


def test_diagnostic_tail_move_is_legal_only_when_it_departs():
    env = scene([(2, 3), (3, 3), (3, 2), (2, 2)], (2, 2), heading=1)
    assert env.legal_actions()[0, 1].item()
    env.food[0] = torch.tensor([2, 3])
    assert not env.legal_actions()[0, 1].item()


def test_tail_observation_retains_local_input_dimensions_and_marks_tail():
    env = SnakeBatch(10, [42], body_mode="tail")
    obs = env.observe().reshape(1, 3, 11, 11)
    assert obs[0, 1, 5, 5] == 1
    assert obs[0, 1, 6, 5] == 1
    assert obs[0, 1, 7, 5] == 0.25
    old = SnakeBatch(10, [42])
    assert old.observe().reshape(1, 3, 11, 11)[0, 1, 7, 5] == 1


def test_starvation_penalty_is_separate_from_collision():
    env = scene([(4, 2), (3, 2), (2, 2)], (2, 2), starvation=1)
    env.step(torch.tensor([1]))
    assert env.starved.item()
    assert not env.avoidable_collision.item()
    assert env.fitness(shaping=0, starvation_penalty=1).item() == -1

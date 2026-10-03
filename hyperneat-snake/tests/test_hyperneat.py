from pathlib import Path

import neat
import numpy as np
import pytest
import torch

from hyperneat.cppn import evaluate_cppn
from hyperneat.substrate import Substrate, Policy


def configuration():
    return neat.Config(neat.DefaultGenome, neat.DefaultReproduction,
                       neat.DefaultSpeciesSet, neat.DefaultStagnation,
                       str(Path(__file__).parents[1] / "neat.cfg"))


@pytest.mark.parametrize("activation", ["gauss", "sin", "abs", "identity", "sigmoid"])
@pytest.mark.parametrize("channel_cppn", [False, True])
def test_torch_cppn_matches_neat_with_mutated_topologies(activation, channel_cppn):
    config = configuration()
    if channel_cppn:
        config.genome_config.num_outputs = 4
        config.genome_config.output_keys = [0, 1, 2, 3]
    config.pop_size = 4
    genomes = list(neat.Population(config).population.values())
    inputs = np.random.default_rng(91).normal(0, 3, (20, 7))
    for genome in genomes:
        for _ in range(4):
            genome.mutate(config.genome_config)
        for node in genome.nodes.values():
            node.activation = activation
        reference = neat.nn.FeedForwardNetwork.create(genome, config)
        expected = np.array([reference.activate(row) for row in inputs])
        actual = evaluate_cppn(genome, config, torch.tensor(inputs)).numpy()
        np.testing.assert_allclose(actual, expected, atol=1e-10, rtol=1e-10)


def test_substrate_coordinates_decode_signed_weights_and_action_order():
    config = configuration()
    genome = next(iter(neat.Population(config).population.values()))
    for node in genome.nodes.values():
        node.activation = "identity"
        node.bias = 0
        node.response = 1
    for connection in genome.connections.values():
        connection.weight = 0
    genome.connections[(-1, 0)].weight = 1  # output 0 = x1
    genome.connections[(-4, 1)].weight = 1  # output 1 = x2
    substrate = Substrate()
    policy = substrate.build([genome], config)
    assert policy.input_weights.shape == (1, 363, 121)
    assert policy.output_weights.shape == (1, 121, 3)
    assert substrate.query_count == 44286
    assert policy.input_weights[0, 0, 0] == -3
    assert policy.input_weights[0, 10, 0] == 3
    torch.testing.assert_close(policy.output_weights[0, 0], torch.tensor([-3., 0., 3.]))


def test_channel_generators_route_food_body_wall_independently():
    from train import load_config
    config = load_config(population=4, seed=42, channel_cppn=True)
    genome = next(iter(neat.Population(config).population.values()))
    for node in genome.nodes.values():
        node.activation, node.response = "identity", 1.
        node.bias = {0: -1., 1: 0., 2: 0., 3: 1.}[node.key]
    for connection in genome.connections.values():
        connection.weight = 0.
    genome.connections[(-4, 1)].weight = 1.
    policy = Substrate().build([genome], config)
    assert torch.all(policy.input_weights[:, :121] == -3)
    assert torch.all(policy.input_weights[:, 121:242] == 0)
    assert torch.all(policy.input_weights[:, 242:] == 3)
    torch.testing.assert_close(policy.output_weights[0, 0], torch.tensor([-3., 0., 3.]))


def test_local_substrate_direct_connections_are_evolved_and_can_choose_collision():
    from train import load_config
    config = load_config(population=4, seed=42, channel_cppn=True)
    genome = next(iter(neat.Population(config).population.values()))
    for node in genome.nodes.values():
        node.activation, node.bias, node.response = "identity", 0., 1.
    for connection in genome.connections.values():
        connection.weight = 0.
    # Body generator = minus distance. Close source/action locations have weaker
    # negative weights, so this deliberately favors moving TOWARD the obstacle.
    genome.connections[(-6, 2)].weight = -3.
    policy = Substrate(local_skip=True).build([genome], config)
    observation = torch.zeros(1, 363)
    observation[0, 121 + 5 * 11 + 4] = 1.  # immediate body on left
    assert policy.actions(observation).item() == 0
    assert torch.count_nonzero(policy.input_weights[:, 121:]) == 0
    assert policy.skip_weights.shape == (1, 363, 3)
    assert torch.count_nonzero(policy.skip_weights[:, :121]) == 0


def test_zero_policy_prefers_straight_and_handles_multiple_seeds():
    policy = Policy(torch.zeros(2, 363, 121), torch.zeros(2, 121, 3))
    actions = policy.actions(torch.zeros(6, 363))
    assert actions.tolist() == [1] * 6


def test_policy_trace_contains_actual_hidden_and_logits_without_changing_actions():
    policy = Policy(torch.ones(1, 3, 2), torch.tensor([[[1., 2., -1.], [1., 2., -1.]]]))
    observations = torch.tensor([[1., 0., 0.], [0., 0., 0.]])
    trace = policy.forward(observations)
    expected_hidden = torch.tanh(torch.tensor(1. / 3**0.5))
    torch.testing.assert_close(trace.hidden[0], expected_hidden.repeat(2))
    torch.testing.assert_close(trace.logits[0], expected_hidden * torch.tensor([2., 4., -2.]) / 2**0.5)
    assert trace.actions.tolist() == [1, 1]
    torch.testing.assert_close(trace.inputs, observations)
    torch.testing.assert_close(trace.actions, policy.actions(observations))


@pytest.mark.parametrize("threshold", [-0.1, 1.0])
def test_invalid_substrate_threshold(threshold):
    with pytest.raises(ValueError):
        Substrate(threshold=threshold)

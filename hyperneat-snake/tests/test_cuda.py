import neat
import pytest
import torch

from hyperneat.substrate import Substrate
from snake.env import SnakeBatch
from train import load_config


@pytest.mark.skipif(not torch.cuda.is_available(), reason="CUDA unavailable")
@pytest.mark.parametrize("channel_cppn,local_skip", [(False, False), (True, False), (True, True)])
def test_cuda_game_and_decoder_match_cpu(channel_cppn, local_skip):
    cpu = SnakeBatch(10, [11, 23, 43], body_mode="tail")
    gpu = SnakeBatch(10, [11, 23, 43], device="cuda", body_mode="tail")
    for action in [1, 0, 1, 2, 1, 1, 0, 1, 1]:
        torch.testing.assert_close(cpu.observe(), gpu.observe().cpu())
        cpu.step(torch.full((3,), action))
        gpu.step(torch.full((3,), action, device="cuda"))
    torch.testing.assert_close(cpu.body, gpu.body.cpu())
    torch.testing.assert_close(cpu.food, gpu.food.cpu())
    torch.testing.assert_close(cpu.fitness(), gpu.fitness().cpu())
    for key in ["wall_collision", "self_collision", "avoidable_collision", "forced_trap", "starved"]:
        torch.testing.assert_close(getattr(cpu, key), getattr(gpu, key).cpu())
    config = load_config(population=4, seed=29, channel_cppn=channel_cppn)
    genomes = list(neat.Population(config).population.values())
    a = Substrate(local_skip=local_skip).build(genomes, config)
    b = Substrate(device="cuda", local_skip=local_skip).build(genomes, config)
    torch.testing.assert_close(a.input_weights, b.input_weights.cpu(), atol=2e-5, rtol=2e-5)
    torch.testing.assert_close(a.output_weights, b.output_weights.cpu(), atol=2e-5, rtol=2e-5)
    if local_skip:
        torch.testing.assert_close(a.skip_weights, b.skip_weights.cpu(), atol=2e-5, rtol=2e-5)

import os
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

import neat
import pygame
import pytest

from experiment import save_artifact
from play import GamePlayer, StepClock, draw_frame, main
from train import load_config


@pytest.fixture
def artifact(tmp_path):
    config = load_config(population=4, seed=42)
    genome = next(iter(neat.Population(config).population.values()))
    for node in genome.nodes.values():
        node.activation, node.bias, node.response = "identity", 0., 1.
    for connection in genome.connections.values():
        connection.weight = 0.
    path = tmp_path / "straight.pkl"
    save_artifact(path, genome, config, {"window": 11, "threshold": 0.2, "max_weight": 3.}, {})
    return path


def test_visual_runner_moves_real_policy_pauses_and_switches_boards(artifact):
    player = GamePlayer(artifact, size=10, seed=42, device="cpu")
    assert player.frame()["head"] == (4, 5)
    player.advance()
    assert player.frame()["head"] == (3, 5)
    assert player.frame()["steps"] == 1
    player.paused = True
    player.advance()
    assert player.frame()["steps"] == 1
    original_policy = player.policy
    player.reset(size=50, seed=43)
    assert player.policy is original_policy
    assert player.frame()["steps"] == 0
    assert player.frame()["body"].shape == (50, 50)
    assert player.frame()["food"] != player.frame()["head"]


def test_visual_runner_stops_at_budget(artifact):
    player = GamePlayer(artifact, size=10, seed=42, max_steps=1)
    player.advance()
    player.advance()
    frame = player.frame()
    assert frame["steps"] == 1
    assert frame["status"] == "Step limit"


def test_pygame_renders_real_frame_and_event_loop_exits(artifact):
    pygame.init()
    try:
        player = GamePlayer(artifact, size=10, seed=42)
        surface = pygame.display.set_mode((680, 800))
        draw_frame(surface, player.frame(), fps=8, title="straight.pkl")
        # Board cell (4, 5) is the real controller's initial head, at this size.
        assert surface.get_at((369, 393))[:3] == (113, 239, 165)
        pygame.event.post(pygame.event.Event(pygame.QUIT))
        assert main([str(artifact)]) == 0
    finally:
        pygame.quit()


@pytest.mark.parametrize("kwargs", [{"max_steps": 0}, {"starvation": 0}, {"size": 2}])
def test_visual_runner_rejects_invalid_settings(artifact, kwargs):
    with pytest.raises(ValueError):
        GamePlayer(artifact, **kwargs)


@pytest.mark.parametrize("fps", [8, 30, 60])
def test_step_clock_preserves_speed_despite_render_overshoot(fps):
    timer = StepClock(fps, now=0)
    count = sum(timer.due(index * 0.017) for index in range(1, 121))
    assert count == int(120 * 0.017 * fps)


def test_step_clock_bounds_catchup_and_resets_on_control_change():
    timer = StepClock(60, now=0)
    assert timer.due(100) == 8
    assert timer.due(100) == 0
    timer.reset(100, fps=8)
    assert timer.due(100.124) == 0
    assert timer.due(100.125) == 1

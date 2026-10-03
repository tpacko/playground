import os
os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

import neat
import numpy as np
import pygame
import torch

from analytics import AnalysisPanel, cppn_graph, heatmap_surface
from experiment import save_artifact
from hyperneat.substrate import Policy
from play import GamePlayer
from train import load_config


def test_cppn_graph_shows_actual_enabled_and_disabled_connections():
    config = load_config(population=4, seed=42)
    genome = next(iter(neat.Population(config).population.values()))
    genome.mutate_add_node(config.genome_config)
    graph = cppn_graph(genome, config)
    assert set(graph["nodes"]) == set(config.genome_config.input_keys) | set(genome.nodes)
    assert any(not edge["enabled"] for edge in graph["edges"])
    for edge in graph["edges"]:
        assert edge["weight"] == genome.connections[(edge["source"], edge["target"])].weight
        if edge["enabled"]:
            assert graph["nodes"][edge["source"]]["layer"] < graph["nodes"][edge["target"]]["layer"]
    assert graph["nodes"][-1]["label"] == "x1"
    assert graph["nodes"][0]["activation"] == genome.nodes[0].activation


def test_signed_heatmap_keeps_rows_columns_and_negative_positive_colors():
    pygame.init()
    try:
        surface = heatmap_surface(np.array([[-1., 0.], [0., 1.]]), (40, 40), scale=1)
        assert surface.get_at((5, 5)).r > surface.get_at((5, 5)).b
        assert surface.get_at((35, 35)).b > surface.get_at((35, 35)).r
        assert surface.get_at((35, 5)) == surface.get_at((5, 35))
    finally:
        pygame.quit()


def test_live_trace_matches_displayed_state_and_inspection_is_read_only(tmp_path):
    config = load_config(population=4, seed=42)
    genome = next(iter(neat.Population(config).population.values()))
    path = tmp_path / "agent.pkl"
    save_artifact(path, genome, config, {"window": 11, "threshold": .2, "max_weight": 3}, {})
    player = GamePlayer(path)
    player.advance()
    frame = player.frame()
    np.testing.assert_array_equal(frame["analysis"]["inputs"].reshape(1, -1), player.env.observe().numpy())
    before = player.env.body.clone()
    pygame.init()
    try:
        panel = AnalysisPanel(player)
        surface = pygame.Surface((650, 720))
        for tab in range(3):
            panel.tab = tab
            panel.draw(surface, frame)
        assert torch.equal(before, player.env.body)
        panel.tab = 0
        panel.draw(surface, frame)
        rect = panel.hidden_rect
        panel.click((rect.left + rect.width // 2, rect.top + rect.height // 2))
        assert panel.selected_hidden == 60
    finally:
        pygame.quit()

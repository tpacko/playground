"""Read-only Pygame inspection of evolved topology, decoded weights and policy traces."""

from functools import lru_cache

import numpy as np
import pygame

BACKGROUND = (13, 21, 30)
PANEL = (20, 33, 44)
TEXT = (228, 239, 244)
MUTED = (139, 159, 175)
NEGATIVE = (231, 111, 94)
POSITIVE = (73, 181, 235)
ZERO = (23, 38, 51)
INPUT_LABELS = ["x1", "y1", "channel", "x2", "y2", "distance", "bias"]
ACTION_LABELS = ["Left", "Straight", "Right"]


def cppn_graph(genome, config):
    """Include all actual genes, even disabled links and disconnected nodes."""
    gc = config.genome_config
    edges = [{"source": c.key[0], "target": c.key[1], "weight": c.weight,
              "enabled": c.enabled} for c in genome.connections.values()]
    levels = {key: 0 for key in gc.input_keys}
    pending = set(genome.nodes)
    while pending:
        ready = []
        for key in sorted(pending):
            sources = [e["source"] for e in edges if e["enabled"] and e["target"] == key]
            if all(source in levels for source in sources):
                levels[key] = 1 + max((levels[source] for source in sources), default=0)
                ready.append(key)
        if not ready:
            raise ValueError("CPPN graph contains a cycle or missing source")
        pending.difference_update(ready)
    nodes = {key: {"layer": 0, "label": label, "activation": "input", "kind": "input"}
             for key, label in zip(gc.input_keys, INPUT_LABELS)}
    for key, node in genome.nodes.items():
        kind = "output" if key in gc.output_keys else "hidden"
        labels = ({0: "Food weights", 1: "Action weights", 2: "Body weights", 3: "Wall weights"}
                  if gc.output_keys == [0, 1, 2, 3] else {0: "Input weights", 1: "Action weights"})
        label = labels.get(key, str(key)) if kind == "output" else str(key)
        nodes[key] = {"layer": levels[key], "label": label, "activation": node.activation,
                      "kind": kind, "bias": node.bias, "response": node.response}
    return {"nodes": nodes, "edges": edges}


def heatmap_surface(values, size, scale=1):
    array = np.nan_to_num(np.asarray(values, dtype=float)).clip(-scale, scale) / max(scale, 1e-12)
    magnitude = np.abs(array)[..., None]
    end = np.where((array < 0)[..., None], np.array(NEGATIVE), np.array(POSITIVE))
    rgb = (np.array(ZERO) + magnitude * (end - np.array(ZERO))).astype(np.uint8)
    image = pygame.surfarray.make_surface(rgb.transpose(1, 0, 2))
    return pygame.transform.scale(image, size)


@lru_cache(maxsize=20)
def font(size=16, bold=False):
    return pygame.font.SysFont("Segoe UI", size, bold=bold)


def text(surface, value, position, color=TEXT, size=16, bold=False):
    surface.blit(font(size, bold).render(str(value), True, color), position)


class AnalysisPanel:
    titles = ["Live activations", "Evolved CPPN", "Substrate weights"]

    def __init__(self, player):
        self.graph = cppn_graph(player.genome, player.config)
        self.window = player.substrate["window"]
        self.input_weights = player.policy.input_weights[0].cpu().numpy().copy()
        self.output_weights = player.policy.output_weights[0].cpu().numpy().copy()
        self.skip_weights = (player.policy.skip_weights[0].cpu().numpy().copy()
                             if player.policy.skip_weights is not None else None)
        self.weight_scale = player.substrate["max_weight"]
        self.metadata = player.metadata
        self.tab = 0
        self.selected_hidden = self.window**2 // 2
        self.hidden_rect = pygame.Rect(0, 0, 0, 0)
        self.tabs = []
        self.hover_position = None

    def click(self, position):
        for index, rect in enumerate(self.tabs):
            if rect.collidepoint(position):
                self.tab = index
                return
        if self.tab == 0 and self.hidden_rect.collidepoint(position):
            x = min(self.window - 1, int((position[0] - self.hidden_rect.x) * self.window / self.hidden_rect.width))
            y = min(self.window - 1, int((position[1] - self.hidden_rect.y) * self.window / self.hidden_rect.height))
            self.selected_hidden = y * self.window + x

    def draw(self, surface, frame):
        surface.fill(BACKGROUND)
        width, height = surface.get_size()
        text(surface, "Network inspector", (24, 15), size=23, bold=True)
        self.tabs = []
        tab_width = (width - 48) // 3
        for index, title in enumerate(self.titles):
            rect = pygame.Rect(24 + index * tab_width, 53, tab_width - 4, 32)
            self.tabs.append(rect)
            pygame.draw.rect(surface, (33, 62, 82) if self.tab == index else PANEL, rect, border_radius=4)
            text(surface, title, (rect.x + 10, rect.y + 7), size=14)
        if self.tab == 0:
            self._live(surface, frame)
        elif self.tab == 1:
            self._graph(surface)
        else:
            self._weights(surface)
        y = height - 40
        text(surface, "Negative", (24, y), NEGATIVE, size=12)
        text(surface, "Zero", (100, y), MUTED, size=12)
        text(surface, "Positive", (150, y), POSITIVE, size=12)
        text(surface, "Tab cycles views", (width - 145, y), MUTED, size=12)

    def _map(self, surface, values, rect, scale=1, selected=None):
        surface.blit(heatmap_surface(values, rect.size, scale), rect.topleft)
        if selected is not None:
            cell = rect.width / self.window
            row, col = divmod(selected, self.window)
            pygame.draw.rect(surface, TEXT, (rect.x + col * cell, rect.y + row * cell, cell + 1, cell + 1), 2)

    def _live(self, surface, frame):
        width = surface.get_width()
        trace = frame["analysis"]
        tile = min(150, (width - 80) // 3)
        stride = (width - 48) // 3
        text(surface, "What the snake sees", (24, 102), bold=True)
        text(surface, "Local coordinates: forward is up; pale food on the edge is the compass.", (24, 126), MUTED, 12)
        inputs = trace["inputs"].reshape(3, self.window, self.window)
        for index, label in enumerate(["Food + compass", "Body", "Wall"]):
            x = 24 + index * stride
            text(surface, label, (x, 151), size=13)
            self._map(surface, inputs[index], pygame.Rect(x, 174, tile, tile))
        text(surface, "Hidden activations", (24, 339), bold=True)
        hidden_size = min(208, (width - 70) // 2)
        self.hidden_rect = pygame.Rect(24, 371, hidden_size, hidden_size)
        self._map(surface, trace["hidden"].reshape(self.window, self.window), self.hidden_rect,
                  selected=self.selected_hidden)
        text(surface, "tanh range -1 to +1; click a neuron", (24, 584), MUTED, 12)
        x = hidden_size + 55
        text(surface, "Action scores", (x, 339), bold=True)
        logits = trace["logits"]
        scale = max(1e-12, float(np.abs(logits).max()))
        available = max(50, width - x - 32)
        middle = x + available // 2
        for index, label in enumerate(ACTION_LABELS):
            y = 380 + index * 56
            text(surface, f"{label}   {logits[index]:+.3g}", (x, y), size=14)
            if "legal" in trace:
                text(surface, "clear" if trace["legal"][index] else "blocked", (x + available - 54, y),
                     MUTED if trace["legal"][index] else NEGATIVE, 11)
            pygame.draw.line(surface, MUTED, (middle, y + 28), (middle, y + 45))
            length = float(logits[index]) / scale * (available // 2 - 2)
            pygame.draw.rect(surface, NEGATIVE if length < 0 else POSITIVE,
                             (middle + min(0, length), y + 31, max(1, abs(length)), 10))
        next_action = trace["next_action"]
        last = trace["last_action"]
        text(surface, f"Next: {ACTION_LABELS[next_action] if next_action is not None else 'Game ended'}", (x, 552), size=14)
        text(surface, f"Last move: {ACTION_LABELS[last] if last is not None else 'None'}", (x, 574), MUTED, 12)
        text(surface, f"Input weights for hidden neuron {self.selected_hidden}", (24, 616), size=14, bold=True)
        small = min(94, (width - 80) // 3)
        weights = self.input_weights[:, self.selected_hidden].reshape(3, self.window, self.window)
        for index, label in enumerate(["Food", "Body", "Wall"]):
            x = 24 + index * stride
            text(surface, label, (x, 640), MUTED, 12)
            self._map(surface, weights[index], pygame.Rect(x, 661, small, small), self.weight_scale)
        if self.skip_weights is not None:
            text(surface, "Body/wall use direct action connections; inspect them in Substrate weights.",
                 (24, 758), MUTED, 12)

    def _weights(self, surface):
        width = surface.get_width()
        tile = min(150 if self.skip_weights is not None else 170, (width - 80) // 3)
        stride = (width - 48) // 3
        cells = self.window**2
        text(surface, f"Decoded substrate: {3*cells} inputs > {cells} hidden > 3 actions", (24, 106), bold=True)
        density = 100 * np.count_nonzero(self.input_weights) / self.input_weights.size
        text(surface, f"Fixed positions, evolved weights. Input links expressed: {density:.1f}%", (24, 133), MUTED, 13)
        if self.skip_weights is None:
            text(surface, "Input-to-hidden matrices", (24, 176), bold=True)
            text(surface, "Rows: input cells; columns: hidden cells, both in row-major order.", (24, 201), MUTED, 12)
            for index, name in enumerate(["Food", "Body", "Wall"]):
                x = 24 + index * stride
                text(surface, name, (x, 233), size=13)
                self._map(surface, self.input_weights[index*cells:(index+1)*cells],
                          pygame.Rect(x, 257, tile, tile), self.weight_scale)
        else:
            text(surface, "Food-to-hidden", (24, 176), bold=True)
            text(surface, "Rows: food; columns: hidden", (24, 201), MUTED, 11)
            self._map(surface, self.input_weights[:cells], pygame.Rect(24, 235, tile, tile), self.weight_scale)
            x0 = 24 + stride
            text(surface, "Direct obstacle-to-action weights", (x0, 176), bold=True)
            small = min(84, (width - x0 - 50) // 3)
            for channel, name in [(1, "Body"), (2, "Wall")]:
                y = 211 + (channel - 1) * 127
                text(surface, name, (x0, y), MUTED, 12)
                for action, label in enumerate(ACTION_LABELS):
                    x = x0 + action * (small + 16)
                    text(surface, label, (x, y + 22), size=11)
                    values = self.skip_weights[channel*cells:(channel+1)*cells, action]
                    self._map(surface, values.reshape(self.window, self.window),
                              pygame.Rect(x, y + 44, small, small), self.weight_scale)
            text(surface, "All direct weights evolve; no collision mask is applied.", (24, 480), MUTED, 12)
        offset = 42 if self.skip_weights is not None else 0
        text(surface, "Hidden-to-action maps", (24, 462 + offset), bold=True)
        text(surface, "Each square is a hidden cell's connection to that action.", (24, 487 + offset), MUTED, 12)
        for index, name in enumerate(ACTION_LABELS):
            x = 24 + index * stride
            text(surface, name, (x, 523 + offset), size=13)
            self._map(surface, self.output_weights[:, index].reshape(self.window, self.window),
                      pygame.Rect(x, 548 + offset, tile, tile), self.weight_scale)
        text(surface, f"All maps use the fixed weight range +/-{self.weight_scale:g}",
             (24, 548 + offset + tile + 20), MUTED, 13)

    def _graph(self, surface):
        width, height = surface.get_size()
        nodes, edges = self.graph["nodes"], self.graph["edges"]
        enabled = sum(edge["enabled"] for edge in edges)
        text(surface, f"Evolved CPPN: {len(nodes)} nodes, {enabled} enabled links", (24, 104), bold=True)
        text(surface, "This graph generates the substrate weights; it is not the playing network.", (24, 131), MUTED, 12)
        text(surface, f"Saved generation: {self.metadata.get('generation', 'unknown')}", (24, 155), MUTED, 13)
        maximum = max(node["layer"] for node in nodes.values())
        positions = {}
        for layer in range(maximum + 1):
            keys = [key for key, node in nodes.items() if node["layer"] == layer]
            for index, key in enumerate(keys):
                x = 64 + layer * (width - 128) / max(1, maximum)
                y = 224 + (index + .5) * (height - 314) / max(1, len(keys))
                positions[key] = (round(x), round(y))
        for edge in sorted(edges, key=lambda edge: edge["enabled"]):
            a, b = positions[edge["source"]], positions[edge["target"]]
            color = (43, 51, 62) if not edge["enabled"] else (NEGATIVE if edge["weight"] < 0 else POSITIVE)
            thickness = min(4, max(1, round(abs(edge["weight"])))) if edge["enabled"] else 1
            pygame.draw.line(surface, color, a, b, thickness)
            # Small arrowhead makes direction explicit.
            delta = np.array(b, dtype=float) - a
            norm = np.linalg.norm(delta)
            if norm > 0:
                vector = delta / norm
                tip = np.array(b) - vector * 20
                back = tip - vector * 7
                perpendicular = np.array([-vector[1], vector[0]]) * 4
                pygame.draw.polygon(surface, color, [tip, back + perpendicular, back - perpendicular])
        for key, node in nodes.items():
            x, y = positions[key]
            color = (35, 74, 92) if node["kind"] == "input" else (50, 98, 87) if node["kind"] == "output" else (67, 68, 95)
            pygame.draw.circle(surface, BACKGROUND, (x, y), 19)
            pygame.draw.circle(surface, color, (x, y), 16)
            label = str(key) if node["kind"] != "input" else node["label"]
            image = font(12).render(label, True, TEXT)
            surface.blit(image, image.get_rect(center=(x, y)))
            if node["kind"] != "input":
                activation = font(11).render(node["activation"], True, MUTED)
                surface.blit(activation, activation.get_rect(center=(x, y + 29)))
                if node["kind"] == "output":
                    label_image = font(12).render(node["label"], True, TEXT)
                    surface.blit(label_image, label_image.get_rect(midright=(x + 18, y - 30)))
        text(surface, "Line width: |weight|. Faint links: disabled genes.", (24, height - 68), MUTED, 12)
        detail = "Hover a node or link to inspect its exact parameters."
        if self.hover_position is not None:
            cursor = np.array(self.hover_position)
            for key, position in positions.items():
                if np.linalg.norm(cursor - position) <= 20:
                    node = nodes[key]
                    detail = f"Node {key}: {node['label']} / {node['activation']}"
                    if node["kind"] != "input":
                        detail += f" / bias {node['bias']:+.4g}, response {node['response']:.4g}"
                    break
            else:
                nearest = (6, None)
                for edge in edges:
                    a, b = np.array(positions[edge["source"]]), np.array(positions[edge["target"]])
                    delta = b - a
                    fraction = np.clip(np.dot(cursor - a, delta) / max(1, np.dot(delta, delta)), 0, 1)
                    distance = np.linalg.norm(cursor - (a + fraction * delta))
                    if distance < nearest[0]:
                        nearest = (distance, edge)
                if nearest[1] is not None:
                    edge = nearest[1]
                    detail = f"{'Enabled' if edge['enabled'] else 'Disabled'} link {edge['source']} > {edge['target']}: weight {edge['weight']:+.5g}"
        text(surface, detail, (24, height - 91), MUTED, 12)

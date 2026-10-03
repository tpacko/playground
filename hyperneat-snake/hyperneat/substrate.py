"""Channel-major 11x11 input, 11x11 hidden, and left/straight/right output."""

import math
from dataclasses import dataclass

import torch

from .cppn import evaluate_cppn


@dataclass
class PolicyTrace:
    inputs: torch.Tensor
    hidden: torch.Tensor
    logits: torch.Tensor
    actions: torch.Tensor


@dataclass
class Policy:
    input_weights: torch.Tensor
    output_weights: torch.Tensor
    skip_weights: torch.Tensor | None = None

    @torch.no_grad()
    def forward(self, observations):
        count, inputs, _ = self.input_weights.shape
        if observations.ndim != 2 or observations.shape[1] != inputs or observations.shape[0] % count:
            raise ValueError("Observations must contain equal numbers of games per genome")
        games = observations.reshape(count, -1, inputs)
        hidden = torch.tanh(torch.bmm(games, self.input_weights) / math.sqrt(inputs))
        logits = torch.bmm(hidden, self.output_weights) / math.sqrt(hidden.shape[-1])
        if self.skip_weights is not None:
            logits += torch.bmm(games, self.skip_weights)
        # Prefer straight on exact ties without changing any unequal logits.
        best = logits.argmax(-1)
        best = torch.where(logits[..., 1] == logits.amax(-1), 1, best)
        return PolicyTrace(observations, hidden.reshape(-1, hidden.shape[-1]),
                           logits.reshape(-1, 3), best.flatten())

    def actions(self, observations):
        return self.forward(observations).actions


class Substrate:
    def __init__(self, device="cpu", window=11, threshold=0.2, max_weight=3.0, local_skip=False):
        if not 0 <= threshold < 1 or max_weight <= 0:
            raise ValueError("Require threshold in [0, 1) and positive max_weight")
        if window < 3 or window % 2 != 1:
            raise ValueError("Window must be odd and at least 3")
        self.device = torch.device(device)
        self.window, self.threshold, self.max_weight = window, threshold, max_weight
        self.local_skip = local_skip
        axis = torch.linspace(-1, 1, window, device=self.device)
        y, x = torch.meshgrid(axis, axis, indexing="ij")
        hidden = torch.stack([x.flatten(), y.flatten(), torch.zeros(window * window, device=self.device)], 1)
        inputs = hidden.repeat(3, 1)
        inputs[:, 2] = torch.arange(-1, 2, device=self.device).repeat_interleave(window * window)
        outputs = torch.tensor([[-1., 1., 0.], [0., 1., 0.], [1., 1., 0.]], device=self.device)
        self.input_queries = self._queries(inputs, hidden)
        self.output_queries = self._queries(hidden, outputs)
        self.queries = torch.cat([self.input_queries, self.output_queries])
        if local_skip:
            center = window // 2
            neighbors = torch.tensor([center * window + center - 1,
                                      (center - 1) * window + center,
                                      center * window + center + 1], device=self.device)
            self.skip_indices = torch.cat([neighbors + window * window, neighbors + 2 * window * window])
            locations = inputs[self.skip_indices]
            targets = inputs[neighbors].clone()
            self.skip_queries = self._queries(locations, targets)
            self.queries = torch.cat([self.input_queries[:window**4], self.output_queries, self.skip_queries])
        self.query_count = self.queries.shape[0]

    @staticmethod
    def _queries(source, target):
        a = source.repeat_interleave(len(target), dim=0)
        b = target.repeat(len(source), 1)
        distance = torch.linalg.vector_norm(a[:, :2] - b[:, :2], dim=1)
        return torch.stack([a[:, 0], a[:, 1], a[:, 2], b[:, 0], b[:, 1], distance,
                            torch.ones_like(distance)], 1)

    def _weights(self, value):
        value = value.clamp(-1, 1)
        magnitude = (value.abs() - self.threshold).clamp_min(0) / (1 - self.threshold)
        return value.sign() * magnitude * self.max_weight

    @torch.no_grad()
    def build(self, genomes, config):
        if not genomes:
            raise ValueError("At least one genome is required")
        ins, outs, skips = [], [], []
        hidden = self.window ** 2
        split = len(self.input_queries)
        for genome in genomes:
            values = evaluate_cppn(genome, config, self.queries)
            if self.local_skip:
                if config.genome_config.output_keys != [0, 1, 2, 3]:
                    raise ValueError("Local substrate requires --channel-cppn")
                food_split = hidden * hidden
                weights = torch.zeros(3 * hidden, hidden, device=self.device)
                weights[:hidden] = self._weights(values[:food_split, 0]).reshape(hidden, hidden)
                ins.append(weights)
                action_end = food_split + len(self.output_queries)
                outs.append(self._weights(values[food_split:action_end, 1]).reshape(hidden, 3))
                generators = torch.tensor([2, 3], device=self.device).repeat_interleave(9)
                direct = self._weights(values[action_end:].gather(1, generators[:, None])).reshape(6, 3)
                skip = torch.zeros(3 * hidden, 3, device=self.device)
                skip[self.skip_indices] = direct
                skips.append(skip)
                continue
            if config.genome_config.output_keys == [0, 1, 2, 3]:
                channel = torch.tensor([0, 2, 3], device=self.device).repeat_interleave(hidden * hidden)
                input_values = values[:split].gather(1, channel[:, None]).flatten()
            else:
                input_values = values[:split, 0]
            ins.append(self._weights(input_values).reshape(3 * hidden, hidden))
            outs.append(self._weights(values[split:, 1]).reshape(hidden, 3))
        return Policy(torch.stack(ins), torch.stack(outs), torch.stack(skips) if skips else None)

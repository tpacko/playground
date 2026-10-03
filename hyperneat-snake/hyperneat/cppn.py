"""Evaluate one arbitrary feed-forward CPPN across all queries in torch."""

import torch
from neat.graphs import feed_forward_layers


def activation(name, value):
    if name == "gauss":
        return torch.exp(-5 * value.clamp(-3.4, 3.4).square())
    if name == "sin":
        return torch.sin((5 * value).clamp(-60, 60))
    if name == "abs":
        return value.abs()
    if name == "identity":
        return value
    if name == "sigmoid":
        return torch.sigmoid((5 * value).clamp(-60, 60))
    raise ValueError(f"Unsupported CPPN activation: {name}")


@torch.no_grad()
def evaluate_cppn(genome, config, inputs):
    gc = config.genome_config
    if not gc.feed_forward:
        raise ValueError("Only feed-forward CPPNs are supported")
    if inputs.ndim != 2 or inputs.shape[1] != len(gc.input_keys):
        raise ValueError("CPPN inputs must have shape (queries, num_inputs)")
    connections = [c for c in genome.connections.values() if c.enabled]
    layers, required = feed_forward_layers(gc.input_keys, gc.output_keys, [c.key for c in connections])
    required = required.union(gc.input_keys)
    zero = torch.zeros(inputs.shape[0], dtype=inputs.dtype, device=inputs.device)
    values = {key: inputs[:, i] for i, key in enumerate(gc.input_keys)}
    values.update({key: zero for key in gc.output_keys})
    for layer in layers:
        for key in sorted(layer):
            node = genome.nodes[key]
            if node.aggregation != "sum":
                raise ValueError("Only sum CPPN aggregation is supported")
            total = zero
            for connection in connections:
                source, target = connection.key
                if target == key and source in required:
                    total = total + values[source] * connection.weight
            values[key] = activation(node.activation, node.bias + node.response * total)
    return torch.stack([values[key] for key in gc.output_keys], 1)

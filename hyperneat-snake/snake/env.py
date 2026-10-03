"""Tensor Snake: headings up/right/down/left, actions left/straight/right.

Body values are remaining lifetimes; the tail has value 1. No Python loop
depends on the number of games. Coordinates are (row, column).
"""

import torch


class SnakeBatch:
    def __init__(self, size, seeds, device="cpu", starvation=None, window=11, body_mode="binary"):
        if size < 3 or len(seeds) == 0 or (starvation is not None and starvation < 1):
            raise ValueError("Require size >= 3, at least one seed and positive starvation")
        if window < 3 or window % 2 != 1:
            raise ValueError("Observation window must be odd and at least 3")
        self.size, self.window = size, window
        if body_mode not in {"binary", "tail"}:
            raise ValueError("Body mode must be binary or tail")
        self.body_mode = body_mode
        self.device = torch.device(device)
        self.starvation = starvation if starvation is not None else 3 * size * size
        count = len(seeds)
        self.rows = torch.arange(count, device=self.device)
        self.body = torch.zeros((count, size, size), dtype=torch.int32, device=self.device)
        y, x = min(size // 2 - 1, size - 3), size // 2
        self.head = torch.tensor([y, x], device=self.device).repeat(count, 1)
        self.body[:, y, x] = 3
        self.body[:, y + 1, x] = 2
        self.body[:, y + 2, x] = 1
        self.heading = torch.zeros(count, dtype=torch.long, device=self.device)
        self.length = torch.full((count,), 3, dtype=torch.int32, device=self.device)
        self.scores = torch.zeros(count, dtype=torch.int32, device=self.device)
        self.steps = torch.zeros_like(self.scores)
        self.hunger = torch.zeros_like(self.scores)
        self.progress = torch.zeros(count, device=self.device)
        self.alive = torch.ones(count, dtype=torch.bool, device=self.device)
        self.won = torch.zeros_like(self.alive)
        self.wall_collision = torch.zeros_like(self.alive)
        self.self_collision = torch.zeros_like(self.alive)
        self.avoidable_collision = torch.zeros_like(self.alive)
        self.forced_trap = torch.zeros_like(self.alive)
        self.starved = torch.zeros_like(self.alive)
        self.food = torch.zeros((count, 2), dtype=torch.long, device=self.device)
        self.rng = torch.tensor(seeds, dtype=torch.long, device=self.device) & 0xFFFFFFFF
        self.directions = torch.tensor([[-1, 0], [0, 1], [1, 0], [0, -1]], device=self.device)
        radius = window // 2
        ys, xs = torch.meshgrid(torch.arange(-radius, radius + 1, device=self.device),
                                torch.arange(-radius, radius + 1, device=self.device), indexing="ij")
        dy, dx = ys.flatten(), xs.flatten()
        self.offsets = torch.stack([torch.stack([dy, dx], -1), torch.stack([dx, -dy], -1),
                                    torch.stack([-dy, -dx], -1), torch.stack([-dx, dy], -1)])
        self._place_food(self.alive)

    def _place_food(self, mask):
        # Independent streams: inactive games never consume another game's random numbers.
        self.rng = torch.where(mask, (1664525 * self.rng + 1013904223) & 0xFFFFFFFF, self.rng)
        random_value = self.rng.clone()
        for _ in range(2):
            random_value = ((random_value ^ (random_value >> 16)) * 0x45D9F3B) & 0xFFFFFFFF
        random_value ^= random_value >> 16
        free = self.body.flatten(1) == 0
        free_count = free.sum(1)
        rank = random_value.remainder(free_count.clamp_min(1)) + 1
        cumulative = free.cumsum(1, dtype=torch.int32)
        index = ((cumulative == rank[:, None]) & free).to(torch.int32).argmax(1)
        new_food = torch.stack([index // self.size, index % self.size], 1)
        new_food = torch.where((free_count > 0)[:, None], new_food, -1)
        self.food = torch.where(mask[:, None], new_food, self.food)

    @torch.no_grad()
    def legal_actions(self):
        """Diagnostic labels for rewards/reports, never used to override a policy."""
        headings = (self.heading[:, None] + torch.tensor([-1, 0, 1], device=self.device)).remainder(4)
        targets = self.head[:, None, :] + self.directions[headings]
        wall = ((targets < 0) | (targets >= self.size)).any(2)
        safe = targets.clamp(0, self.size - 1)
        occupied = self.body[self.rows[:, None], safe[:, :, 0], safe[:, :, 1]]
        eating = (targets == self.food[:, None, :]).all(2) & ~wall
        return ~wall & (occupied <= (~eating).to(torch.int32)) & self.alive[:, None]

    @torch.no_grad()
    def step(self, actions):
        if actions.shape != self.heading.shape:
            raise ValueError("One relative action is required per game")
        heading = (self.heading + actions - 1).remainder(4)
        target = self.head + self.directions[heading]
        wall = ((target < 0) | (target >= self.size)).any(1)
        safe = target.clamp(0, self.size - 1)
        eating = (target == self.food).all(1) & self.alive & ~wall
        occupied = self.body[self.rows, safe[:, 0], safe[:, 1]]
        collision = wall | (occupied > (~eating).to(torch.int32))
        alternatives = self.legal_actions().any(1)
        self.wall_collision |= self.alive & wall
        self.self_collision |= self.alive & ~wall & collision
        self.avoidable_collision |= self.alive & collision & alternatives
        self.forced_trap |= self.alive & collision & ~alternatives
        moving = self.alive & ~collision
        eating &= moving
        before = (self.food - self.head).abs().sum(1)
        after = (self.food - target).abs().sum(1)
        self.progress += torch.where(moving, (before - after).float() / (2 * (self.size - 1)), 0)
        self.steps += self.alive.to(torch.int32)
        self.hunger = torch.where(eating, 0, self.hunger + self.alive.to(torch.int32))
        decrement = (moving & ~eating).to(torch.int32)
        self.body = (self.body - decrement[:, None, None]).clamp_min(0)
        self.length += eating.to(torch.int32)
        self.scores += eating.to(torch.int32)
        old = self.body[self.rows, safe[:, 0], safe[:, 1]]
        self.body[self.rows, safe[:, 0], safe[:, 1]] = torch.where(moving, self.length, old)
        self.head = torch.where(moving[:, None], target, self.head)
        self.heading = torch.where(moving, heading, self.heading)
        self.won |= eating & (self.length == self.size * self.size)
        self.starved |= moving & ~self.won & (self.hunger >= self.starvation)
        self.alive &= ~collision & ~self.won & (self.hunger < self.starvation)
        self._place_food(eating)

    @torch.no_grad()
    def observe(self):
        positions = self.head[:, None, :] + self.offsets[self.heading]
        wall = ((positions < 0) | (positions >= self.size)).any(2)
        safe = positions.clamp(0, self.size - 1)
        lifetimes = self.body[self.rows[:, None], safe[:, :, 0], safe[:, :, 1]]
        body = ((lifetimes > 0) & ~wall).float()
        if self.body_mode == "tail":
            body = torch.where((lifetimes == 1) & ~wall, 0.25, body)
        food = (positions == self.food[:, None, :]).all(2) & ~wall
        food = food.float()
        # Project distant food onto the local window border; 0.5 distinguishes the compass.
        delta = self.food - self.head
        dy, dx = delta[:, 0], delta[:, 1]
        local = torch.stack([torch.stack([dy, dx], 1), torch.stack([-dx, dy], 1),
                             torch.stack([-dy, -dx], 1), torch.stack([dx, -dy], 1)])
        local = local[self.heading, self.rows].float()
        radius = self.window // 2
        distance = local.abs().amax(1)
        distant = (distance > radius) & (self.food[:, 0] >= 0)
        border = (local * (radius / distance.clamp_min(1))[:, None]).round().long() + radius
        index = border[:, 0] * self.window + border[:, 1]
        food[self.rows, index] = torch.where(distant, 0.5, food[self.rows, index])
        return torch.stack([food, body.float(), wall.float()], 1).flatten(1)

    def fitness(self, shaping=0.05, collision_penalty=0, starvation_penalty=0):
        return (self.scores.float() + shaping * self.progress.clamp(-1, 1)
                - collision_penalty * self.avoidable_collision.float()
                - starvation_penalty * self.starved.float())

    def render(self, game=0):
        board = [["." for _ in range(self.size)] for _ in range(self.size)]
        for y, x in (self.body[game] > 0).nonzero().cpu().tolist():
            board[y][x] = "o"
        fy, fx = self.food[game].cpu().tolist()
        if fy >= 0:
            board[fy][fx] = "*"
        hy, hx = self.head[game].cpu().tolist()
        board[hy][hx] = "^>v<"[self.heading[game].item()]
        wall = "#" * (self.size + 2)
        return "\n".join([wall] + ["#" + "".join(row) + "#" for row in board] + [wall])

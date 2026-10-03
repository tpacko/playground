"""Watch an evolved HyperNEAT Snake agent in a resizable Pygame window."""

import argparse
import os
from pathlib import Path
import time

os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
import pygame
import torch

from experiment import load_artifact, resolve_device
from hyperneat.substrate import Substrate
from snake.env import SnakeBatch
from analytics import AnalysisPanel


class StepClock:
    """Preserve simulation speed across render timing jitter with bounded catch-up."""

    def __init__(self, fps, now):
        self.reset(now, fps)

    def reset(self, now, fps=None):
        self.fps = fps if fps is not None else self.fps
        self.next_step = now + 1 / self.fps

    def due(self, now):
        if now + 1e-9 < self.next_step:
            return 0
        steps = int((now - self.next_step + 1e-9) * self.fps) + 1
        if steps > 8:
            self.next_step = now + 1 / self.fps
            return 8
        self.next_step += steps / self.fps
        return steps


class GamePlayer:
    """Own the policy and simulation independently of the window/rendering layer."""

    def __init__(self, artifact, size=10, seed=42, device="cpu", max_steps=None, starvation=None):
        if max_steps is not None and max_steps < 1:
            raise ValueError("Step limit must be positive")
        self.device = resolve_device(device)
        saved = load_artifact(artifact)
        self.genome, self.config, self.metadata = saved["genome"], saved["config"], saved["metadata"]
        self.substrate = saved["substrate"]
        self.policy = Substrate(device=self.device, **self.substrate).build([saved["genome"]], saved["config"])
        self.max_steps, self.starvation = max_steps, starvation
        self.size, self.seed = size, seed
        self.paused = False
        self.reset()

    def reset(self, size=None, seed=None):
        self.size = size if size is not None else self.size
        self.seed = seed if seed is not None else self.seed
        self.env = SnakeBatch(self.size, [self.seed], device=self.device,
                              starvation=self.starvation, window=self.substrate["window"],
                              body_mode=self.metadata.get("training_settings", {}).get("body_mode", "binary"))
        self.paused = False
        self.last_action = None
        self.trace = self.policy.forward(self.env.observe())

    @property
    def finished(self):
        return not self.env.alive.item() or self.env.steps.item() >= self.step_limit

    @property
    def step_limit(self):
        return self.max_steps if self.max_steps is not None else 10 * self.size * self.size

    @torch.no_grad()
    def advance(self):
        if not self.paused and not self.finished:
            trace = self.policy.forward(self.env.observe())
            self.last_action = trace.actions.item()
            self.env.step(trace.actions)
            self.trace = self.policy.forward(self.env.observe())

    def frame(self):
        env = self.env
        if env.won.item():
            status = "Board filled"
        elif not env.alive.item():
            status = "Starved" if env.hunger.item() >= env.starvation else "Collision"
        elif env.steps.item() >= self.step_limit:
            status = "Step limit"
        else:
            status = "Paused" if self.paused else "Playing"
        return {"body": env.body[0].cpu().numpy().copy(), "head": tuple(env.head[0].cpu().tolist()),
                "food": tuple(env.food[0].cpu().tolist()), "heading": env.heading.item(),
                "foods": env.scores.item(), "length": env.length.item(), "steps": env.steps.item(),
                "size": self.size, "seed": self.seed, "status": status, "finished": self.finished,
                "analysis": {"inputs": self.trace.inputs[0].cpu().numpy().copy(),
                             "hidden": self.trace.hidden[0].cpu().numpy().copy(),
                             "logits": self.trace.logits[0].cpu().numpy().copy(),
                             "legal": self.env.legal_actions()[0].cpu().numpy().copy(),
                             "next_action": self.trace.actions.item() if not self.finished else None,
                             "last_action": self.last_action}}


def draw_frame(surface, frame, fps, title):
    width, height = surface.get_size()
    background, board_color = (13, 21, 30), (20, 33, 44)
    foreground, muted = (228, 239, 244), (139, 159, 175)
    head_color = (113, 239, 165)
    surface.fill(background)
    normal = pygame.font.SysFont("Segoe UI", 17)
    small = pygame.font.SysFont("Segoe UI", 13)
    large = pygame.font.SysFont("Segoe UI", 28, bold=True)

    def label(text, x, y, color=foreground, font=normal):
        surface.blit(font.render(str(text), True, color), (x, y))

    label("HYPERNEAT / SNAKE", 24, 18, font=large)
    name = small.render(title, True, muted)
    surface.blit(name, (max(24, width - name.get_width() - 24), 51))
    cards = [("FOOD", frame["foods"]), ("LENGTH", frame["length"]), ("STEPS", frame["steps"])]
    card_width = (width - 64) // 3
    for index, (name, value) in enumerate(cards):
        x = 24 + index * (card_width + 8)
        pygame.draw.rect(surface, board_color, (x, 75, card_width, 42), border_radius=8)
        label(name, x + 12, 88, muted, small)
        label(value, x + card_width - 50, 82, head_color, large)

    board_size = max(100, min(width - 48, height - 220))
    left, top = (width - board_size) // 2, 132
    size = frame["size"]
    cell = board_size / size
    pygame.draw.rect(surface, board_color, (left, top, board_size, board_size))
    for i in range(size + 1):
        pygame.draw.line(surface, (27, 43, 55), (left + round(i * cell), top),
                         (left + round(i * cell), top + board_size))
        pygame.draw.line(surface, (27, 43, 55), (left, top + round(i * cell)),
                         (left + board_size, top + round(i * cell)))

    body = frame["body"]
    for y, x in zip(*body.nonzero()):
        fraction = float(body[y, x]) / frame["length"]
        color = head_color if (int(y), int(x)) == frame["head"] else (
            35 + int(30 * fraction), 117 + int(75 * fraction), 98 + int(40 * fraction))
        inset = max(1, int(cell * 0.08))
        rect = pygame.Rect(round(left + x * cell) + inset, round(top + y * cell) + inset,
                           max(1, round(cell) - 2 * inset), max(1, round(cell) - 2 * inset))
        pygame.draw.rect(surface, color, rect, border_radius=max(1, int(cell * 0.18)))
    fy, fx = frame["food"]
    if fy >= 0:
        center = (round(left + (fx + 0.5) * cell), round(top + (fy + 0.5) * cell))
        pygame.draw.circle(surface, (250, 112, 111), center, max(2, int(cell * 0.3)))
    # Eyes indicate the relative-action frame even when the grid is large.
    hy, hx = frame["head"]
    cx, cy = left + (hx + 0.5) * cell, top + (hy + 0.5) * cell
    forward_y, forward_x = [(-1, 0), (0, 1), (1, 0), (0, -1)][frame["heading"]]
    for side in [-1, 1]:
        eye_x = cx + forward_x * cell * 0.2 + side * forward_y * cell * 0.17
        eye_y = cy + forward_y * cell * 0.2 - side * forward_x * cell * 0.17
        pygame.draw.circle(surface, background, (round(eye_x), round(eye_y)), max(1, int(cell * 0.045)))

    footer = top + board_size + 12
    status_color = (250, 181, 109) if frame["finished"] else head_color
    label(f"{size} x {size}   /   {frame['status']}   /   {fps} steps/s", 24, footer, status_color)
    label(f"Seed {frame['seed']}", 24, footer + 25, muted, small)
    label("SPACE pause   R new seed   +/- speed   1/2/3 board size   ESC close", 24, footer + 48, muted, small)


def draw_dashboard(surface, frame, fps, title, panel):
    width, height = surface.get_size()
    split = width // 2
    draw_frame(surface.subsurface((0, 0, split, height)), frame, fps, title)
    panel.draw(surface.subsurface((split, 0, width - split, height)), frame)
    pygame.draw.line(surface, (43, 65, 80), (split, 0), (split, height))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path)
    parser.add_argument("--board-size", type=int, default=10)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--fps", type=int, default=8, help="Simulation steps per second (1-60)")
    parser.add_argument("--device", choices=["auto", "cpu", "cuda"], default="cpu")
    parser.add_argument("--max-steps", type=int)
    parser.add_argument("--starvation", type=int)
    parser.add_argument("--loop", action="store_true", help="Automatically start a new seed after each game")
    parser.add_argument("--compact", action="store_true", help="Show only the Snake board")
    args = parser.parse_args(argv)
    if not 1 <= args.fps <= 60:
        parser.error("--fps must be between 1 and 60")
    try:
        player = GamePlayer(args.artifact, args.board_size, args.seed, args.device, args.max_steps, args.starvation)
    except ValueError as error:
        parser.error(str(error))
    pygame.init()
    try:
        surface = pygame.display.set_mode((680, 800) if args.compact else (1320, 860), pygame.RESIZABLE)
        panel = AnalysisPanel(player)
        pygame.display.set_caption("HyperNEAT Snake")
        clock = pygame.time.Clock()
        fps, running = args.fps, True
        scheduler, finished_at = StepClock(fps, time.perf_counter()), None
        while running:
            now = time.perf_counter()
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    running = False
                elif event.type == pygame.VIDEORESIZE:
                    minimum = (640, 680) if args.compact else (1200, 820)
                    surface = pygame.display.set_mode((max(minimum[0], event.w), max(minimum[1], event.h)), pygame.RESIZABLE)
                elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1 and not args.compact:
                    split = surface.get_width() // 2
                    if event.pos[0] >= split:
                        panel.click((event.pos[0] - split, event.pos[1]))
                elif event.type == pygame.MOUSEMOTION and not args.compact:
                    split = surface.get_width() // 2
                    panel.hover_position = (event.pos[0] - split, event.pos[1])
                elif event.type == pygame.KEYDOWN:
                    if event.key == pygame.K_ESCAPE:
                        running = False
                    elif event.key == pygame.K_SPACE:
                        player.paused = not player.paused
                    elif event.key == pygame.K_TAB:
                        panel.tab = (panel.tab + 1) % len(panel.titles)
                    elif event.key == pygame.K_r:
                        player.reset(seed=(player.seed + 1) & 0xFFFFFFFF)
                        finished_at = None
                    elif event.key in (pygame.K_1, pygame.K_2, pygame.K_3):
                        player.reset(size={pygame.K_1: 10, pygame.K_2: 20, pygame.K_3: 50}[event.key])
                        finished_at = None
                    elif event.key in (pygame.K_EQUALS, pygame.K_PLUS, pygame.K_KP_PLUS):
                        fps = min(60, fps + 1)
                    elif event.key in (pygame.K_MINUS, pygame.K_KP_MINUS):
                        fps = max(1, fps - 1)
                    scheduler.reset(now, fps)
            if not running:
                break
            for _ in range(scheduler.due(now)):
                player.advance()
            if player.finished and finished_at is None:
                finished_at = now
            if args.loop and finished_at is not None and now - finished_at >= 2 and not player.paused:
                player.reset(seed=(player.seed + 1) & 0xFFFFFFFF)
                finished_at = None
                scheduler.reset(now, fps)
            frame = player.frame()
            if args.compact:
                draw_frame(surface, frame, fps, args.artifact.name)
            else:
                draw_dashboard(surface, frame, fps, args.artifact.name, panel)
            pygame.display.flip()
            clock.tick(60)
    finally:
        pygame.quit()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

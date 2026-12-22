"""Here comes the flood, are you prepared?  -- playable prototype.

Rendering, input and game phases. The simulation itself lives in sim.py.

    python flood_demo.py                 # play
    python flood_demo.py --frames 600 --auto   # scripted smoke test (works headless)

Controls: LMB build, RMB dig, wheel brush size, SPACE start flood,
F fast-forward, H contours, R reset, ESC quit.
"""
from __future__ import annotations

import argparse
import math

import numpy as np
import pygame

import sim

# ---------------------------------------------------------------------------
# Tunable constants (presentation / game flow; physics constants are in sim.py)
# ---------------------------------------------------------------------------
CELL_PX = 5
MAP_PX = sim.GRID_W * CELL_PX          # 640
HUD_W = 280
FPS = 60
PREP_TIME = 60.0                       # s real time
FAST_FORWARD = 4                       # sim speed multiplier when F is on
MAX_STEPS_PER_FRAME = 16               # avoid spiral of death on slow frames
CONTOUR_STEP = 0.25                    # m between contour lines
GRAPH_W, GRAPH_H = HUD_W - 30, 70
GRAPH_T_MAX = sim.T_END + sim.DRAIN_TIMEOUT

# Terrain colour ramp: (height m, RGB). Green low -> brown -> grey high.
TERRAIN_STOPS = [
    (0.0, (60, 95, 45)),
    (3.0, (80, 130, 55)),
    (5.0, (115, 160, 70)),
    (7.0, (150, 135, 80)),
    (10.0, (135, 105, 75)),
    (14.0, (175, 170, 165)),
]
WATER_SHALLOW = np.array([80, 150, 235], dtype=np.float32)
WATER_DEEP = np.array([15, 40, 120], dtype=np.float32)
HOUSE_OK = (215, 40, 40)
HOUSE_WET = (240, 150, 40)             # currently wet, not yet ruined
HOUSE_FLOODED = (60, 30, 30)
BG = (24, 26, 32)
TEXT = (225, 228, 235)
DIM = (140, 145, 160)
ACCENT = (250, 200, 80)

PREP, FLOOD, RESULT = "PREP", "FLOOD", "RESULT"

_STOP_H = np.array([s[0] for s in TERRAIN_STOPS])
_STOP_C = np.array([s[1] for s in TERRAIN_STOPS], dtype=np.float32)


# ---------------------------------------------------------------------------
# Rendering helpers (numpy -> surfarray)
# ---------------------------------------------------------------------------
def terrain_rgb(z: np.ndarray, contours: bool) -> np.ndarray:
    """Height-coloured, hill-shaded terrain as float32 [h, w, 3]."""
    rgb = np.stack([np.interp(z, _STOP_H, _STOP_C[:, c]) for c in range(3)], axis=-1).astype(np.float32)
    # Simple hillshade (light from the north-west) so levees and ditches read.
    gy, gx = np.gradient(z)
    shade = np.clip(1.0 - 0.9 * (gx + gy), 0.6, 1.35)
    rgb *= shade[..., None]
    if contours:
        band = np.floor(z / CONTOUR_STEP)
        edge = np.zeros(z.shape, dtype=bool)
        edge[:, :-1] |= band[:, :-1] != band[:, 1:]
        edge[:-1, :] |= band[:-1, :] != band[1:, :]
        rgb[edge] *= 0.55
    return rgb


def compose_frame(s: sim.FloodSim, base: np.ndarray) -> np.ndarray:
    """Blend water and houses over the terrain; returns uint8 [w, h, 3] for surfarray."""
    rgb = base.copy()
    d = s.water
    wet = d > sim.DRY_EPS
    t = np.clip(d / 2.0, 0.0, 1.0)[..., None]
    water_col = WATER_SHALLOW * (1 - t) + WATER_DEEP * t
    alpha = (np.clip(0.35 + 0.45 * d, 0.0, 0.9) * wet)[..., None]
    rgb = rgb * (1 - alpha) + water_col * alpha

    hid = s.house_id
    mask = hid >= 0
    ids = hid[mask]
    cols = np.empty((len(sim.HOUSES), 3), dtype=np.float32)
    cols[:] = HOUSE_OK
    if s.house_wet is not None:
        cols[s.house_wet > 0] = HOUSE_WET
        cols[s.house_flooded] = HOUSE_FLOODED
    rgb[mask] = cols[ids]
    return np.clip(rgb, 0, 255).astype(np.uint8).transpose(1, 0, 2)


def compute_forecast(pristine: sim.FloodSim) -> float:
    """Run the flood once with no player action to get the crest height at the
    gauge (river next to the bank gap). Deterministic, so this is 'the' forecast."""
    s = pristine.copy()
    gy = int(sim.GAP_Y)
    gx = int(round(sim.river_center(gy)))
    normal = s.terrain[gy, gx] + s.water[gy, gx]
    peak = normal
    s.start_flood()
    while s.t_flood < sim.T_END:
        s.step()
        peak = max(peak, s.terrain[gy, gx] + s.water[gy, gx])
    return float(peak - normal)


def build_graph_surface(font: pygame.font.Font) -> pygame.Surface:
    """Static hydrograph plot (inflow vs flood time)."""
    surf = pygame.Surface((GRAPH_W, GRAPH_H))
    surf.fill((34, 37, 46))
    ts = np.linspace(0, GRAPH_T_MAX, GRAPH_W)
    qs = np.array([sim.inflow_at(t) for t in ts])
    ys = GRAPH_H - 4 - (qs / (sim.Q_PEAK * 1.1)) * (GRAPH_H - 14)
    pygame.draw.lines(surf, (90, 160, 240), False, list(zip(range(GRAPH_W), ys)), 2)
    xp = int(sim.T_PEAK / GRAPH_T_MAX * GRAPH_W)
    pygame.draw.line(surf, (70, 75, 90), (xp, 0), (xp, GRAPH_H))
    surf.blit(font.render("inflow", True, DIM), (4, 2))
    return surf


# ---------------------------------------------------------------------------
# Game
# ---------------------------------------------------------------------------
class Game:
    def __init__(self) -> None:
        self.pristine = sim.FloodSim.create()       # steady-state base flow snapshot
        self.baseline_volume = self.pristine.total_volume()
        self.forecast_rise = compute_forecast(self.pristine)
        self.brush = 3
        self.show_contours = False
        self.reset()

    def reset(self) -> None:
        self.sim = self.pristine.copy()
        self.phase = PREP
        self.prep_left = PREP_TIME
        self.fast = False
        self.accum = 0.0
        self.terrain_dirty = True

    def start_flood(self) -> None:
        if self.phase == PREP:
            self.phase = FLOOD
            self.sim.start_flood()

    def update(self, real_dt: float, mouse_cell: tuple[float, float] | None, buttons: tuple[bool, bool]) -> None:
        if self.phase == RESULT:
            return
        # Player tools run on real time; panic mode halves the rate during the flood.
        if mouse_cell is not None and (buttons[0] or buttons[1]):
            rate = sim.PANIC_FACTOR if self.phase == FLOOD else 1.0
            self.sim.apply_brush(mouse_cell[0], mouse_cell[1], self.brush, buttons[0], real_dt, rate)
            self.terrain_dirty = True

        if self.phase == PREP:
            self.prep_left -= real_dt
            if self.prep_left <= 0:
                self.start_flood()

        speed = FAST_FORWARD if (self.fast and self.phase == FLOOD) else 1
        self.accum += real_dt * speed
        steps = min(int(self.accum / sim.DT), MAX_STEPS_PER_FRAME)
        self.accum -= steps * sim.DT
        self.accum = min(self.accum, sim.DT)   # drop backlog if we fell behind
        for _ in range(steps):
            self.sim.step()
            if self.phase == FLOOD:
                self.sim.update_houses(sim.DT)
        if self.phase == FLOOD and self.sim.is_finished(self.baseline_volume):
            self.phase = RESULT


def draw_hud(screen: pygame.Surface, g: Game, fonts, graph: pygame.Surface, fps: float) -> None:
    font, big = fonts
    x0 = MAP_PX
    pygame.draw.rect(screen, BG, (x0, 0, HUD_W, MAP_PX))
    s = g.sim
    y = 12

    def line(text, color=TEXT, f=font, gap=4):
        nonlocal y
        surf = f.render(text, True, color)
        screen.blit(surf, (x0 + 14, y))
        y += surf.get_height() + gap

    line("HERE COMES THE FLOOD", ACCENT, big, 8)
    if g.phase == PREP:
        line(f"PREP   {max(g.prep_left, 0):4.1f} s", TEXT, big)
        line(f"Flood crest in {max(g.prep_left, 0) + sim.T_PEAK:.0f} s.", ACCENT)
        line(f"Peak +{g.forecast_rise:.1f} m above normal.", ACCENT)
        line("SPACE: start flood now", DIM, gap=10)
    elif g.phase == FLOOD:
        t = s.t_flood
        line(f"FLOOD  t={t:5.1f} s{'  x4' if g.fast else ''}", (120, 180, 255), big)
        crest = sim.T_PEAK - t
        line(f"Crest in {crest:.0f} s" if crest > 0 else "Crest passed, receding", ACCENT)
        line("Panic mode: tools at half speed", DIM)
        line("F: fast-forward", DIM, gap=10)
    else:
        line("RESULT", ACCENT, big)
        saved = len(sim.HOUSES) - int(s.house_flooded.sum())
        line(f"Houses saved {saved} / {len(sim.HOUSES)}", TEXT, big)
        line(f"Earth used {s.earth_used:.0f} m3")
        line("R to retry", ACCENT, gap=10)

    line(f"Earth stock  {s.earth:6.0f} m3")
    line(f"Brush radius {g.brush}")
    n_flooded = int(s.house_flooded.sum())
    line(f"Houses OK {len(sim.HOUSES) - n_flooded}   flooded {n_flooded}")
    line(f"Inflow {sim.inflow_at(s.t_flood):5.1f} m3/s", gap=8)

    screen.blit(graph, (x0 + 14, y))
    if s.t_flood is not None:
        xm = x0 + 14 + int(min(s.t_flood, GRAPH_T_MAX) / GRAPH_T_MAX * (GRAPH_W - 1))
        pygame.draw.line(screen, ACCENT, (xm, y), (xm, y + GRAPH_H - 1), 2)
    y += GRAPH_H + 10

    line(f"Water {s.total_volume():8.1f} m3", DIM)
    line(f"  in {s.vol_in:7.1f}  out {s.vol_out:7.1f}", DIM)
    line(f"  mass err {s.mass_error():+.1e} m3", DIM)
    line(f"FPS {fps:4.0f}", DIM, gap=10)
    line("LMB build  RMB dig  wheel size", DIM)
    line("H contours  R reset  ESC quit", DIM)


def scripted_input(frame: int) -> tuple[tuple[float, float] | None, tuple[bool, bool]]:
    """--auto mode: sweep a levee along the east bank, dig a bit, then idle."""
    if frame < 240:
        y = 22 + (frame % 80)
        x = float(sim.river_center(y)) + sim.CHANNEL_HALF_WIDTH + sim.CHANNEL_BANK_WIDTH + 2
        return (x, y + 0.5), (True, False)
    if frame < 270:
        return (115.0, 64.0), (False, True)
    return None, (False, False)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", type=int, default=0, help="quit after N frames (0 = run forever)")
    ap.add_argument("--auto", action="store_true", help="scripted input, flood starts at frame 270 with x4")
    args = ap.parse_args()

    pygame.init()
    screen = pygame.display.set_mode((MAP_PX + HUD_W, MAP_PX))
    pygame.display.set_caption("Here comes the flood, are you prepared?")
    fonts = (pygame.font.SysFont("consolas", 15), pygame.font.SysFont("consolas", 20, bold=True))
    clock = pygame.time.Clock()

    game = Game()
    graph = build_graph_surface(fonts[0])
    map_small = pygame.Surface((sim.GRID_W, sim.GRID_H))
    base_rgb = None
    frame = 0
    frame_ms = []

    running = True
    while running:
        real_dt = min(clock.tick(FPS) / 1000.0, 0.1)
        for ev in pygame.event.get():
            if ev.type == pygame.QUIT:
                running = False
            elif ev.type == pygame.KEYDOWN:
                if ev.key == pygame.K_ESCAPE:
                    running = False
                elif ev.key == pygame.K_SPACE:
                    game.start_flood()
                elif ev.key == pygame.K_r:
                    game.reset()
                elif ev.key == pygame.K_f:
                    game.fast = not game.fast
                elif ev.key == pygame.K_h:
                    game.show_contours = not game.show_contours
                    game.terrain_dirty = True
            elif ev.type == pygame.MOUSEWHEEL:
                game.brush = int(np.clip(game.brush + ev.y, sim.BRUSH_MIN, sim.BRUSH_MAX))

        t_start = pygame.time.get_ticks()
        if args.auto:
            mouse_cell, buttons = scripted_input(frame)
            if frame == 270:
                game.start_flood()
                game.fast = True
        else:
            mx, my = pygame.mouse.get_pos()
            mouse_cell = (mx / CELL_PX, my / CELL_PX) if mx < MAP_PX else None
            b = pygame.mouse.get_pressed()
            buttons = (b[0], b[2])
        game.update(real_dt, mouse_cell, buttons)

        # --- render ---
        if game.terrain_dirty or base_rgb is None:
            base_rgb = terrain_rgb(game.sim.terrain, game.show_contours)
            game.terrain_dirty = False
        pygame.surfarray.blit_array(map_small, compose_frame(game.sim, base_rgb))
        pygame.transform.scale(map_small, (MAP_PX, MAP_PX), screen.subsurface((0, 0, MAP_PX, MAP_PX)))
        if mouse_cell is not None and game.phase != RESULT:
            pygame.draw.circle(screen, (255, 255, 255),
                               (int(mouse_cell[0] * CELL_PX), int(mouse_cell[1] * CELL_PX)),
                               int((game.brush + 0.5) * CELL_PX), 1)
        draw_hud(screen, game, fonts, graph, clock.get_fps())
        pygame.display.flip()
        frame_ms.append(pygame.time.get_ticks() - t_start)

        frame += 1
        if args.frames and frame >= args.frames:
            running = False

    s = game.sim
    print(f"frames={frame} phase={game.phase} t_flood={s.t_flood} fps={clock.get_fps():.1f} "
          f"work/frame avg={np.mean(frame_ms):.2f}ms max={np.max(frame_ms)}ms")
    print(f"volume={s.total_volume():.2f} in={s.vol_in:.2f} out={s.vol_out:.2f} mass_err={s.mass_error():.3e} "
          f"min_depth={s.water.min():.3e} max_depth={s.water.max():.2f} finite={bool(np.isfinite(s.water).all())}")
    print(f"earth={s.earth:.1f} used={s.earth_used:.1f} houses_flooded={int(s.house_flooded.sum())}/{len(sim.HOUSES)} "
          f"forecast=+{game.forecast_rise:.2f}m")
    pygame.quit()


if __name__ == "__main__":
    main()

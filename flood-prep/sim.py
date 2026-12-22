"""Flood simulation core: terrain generation, virtual-pipe water model, damage.

Pure numpy, no pygame. Rendering and input live in flood_demo.py so this module
can be ported (e.g. to C++) on its own. Everything here is deterministic: the
terrain uses a fixed seed at generation time and the stepping uses no randomness.

Axes: arrays are indexed [y, x] (row, column). Row 0 is the north edge.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

# ---------------------------------------------------------------------------
# Tunable constants (all in one place)
# ---------------------------------------------------------------------------
GRID_W = 128
GRID_H = 128
CELL_SIZE = 1.0          # m, edge length of one cell (cell area = CELL_SIZE**2)
SEED = 1234              # terrain noise seed (generation only)

# Water model
DT = 0.05                # s, fixed sim timestep
GRAVITY = 9.81           # m/s^2
PIPE_AREA_SCALE = 1.0    # pipe cross-section = scale * upwind depth * cell width
FRICTION = 0.25          # 1/s, linear flux damping (bed friction)
MIN_FACE_DEPTH = 0.02    # m, floor for pipe depth so dry cells can start to wet
DRY_EPS = 0.01           # m, depths below this count as dry (render/damage)

# Terrain shape (heights in m)
FLOODPLAIN_Z_NORTH = 5.0     # floodplain height at the north edge
VALLEY_SLOPE = 0.02          # m drop per cell going south
CHANNEL_DEPTH = 1.6          # river bed below floodplain
CHANNEL_HALF_WIDTH = 5.0     # cells, flat bed half width
CHANNEL_BANK_WIDTH = 2.5     # cells, sloped bank on each side
WEST_TERRACE = 1.4           # west bank sits this much above the floodplain
FLOODPLAIN_TILT = 0.008      # m per cell, east floodplain rises gently away from river
BASIN_CX, BASIN_CY = 88.0, 64.0  # centre of the shallow basin holding the town
BASIN_RX, BASIN_RY = 20.0, 38.0  # basin radii (cells)
BASIN_DEPTH = 0.85           # m below the surrounding floodplain
GAP_Y, GAP_HALF_LEN = 34.0, 6.0  # low spot in the east bank (row, half length)
GAP_DEPTH = 0.45             # m lower than the rest of the bank
HILL_HEIGHT = 9.0            # m above floodplain at the map edges
MIN_TERRAIN = 0.5            # can't dig below this absolute height

# Hydrograph (m^3/s entering at the north edge river cells)
Q_BASE = 6.0
Q_PEAK = 28.0
T_PEAK = 40.0                # s after flood start
T_END = 90.0                 # s, flow back to base
SPINUP_STEPS = 1600          # steps of base flow to reach steady state

# Player tools
EARTH_STOCK = 300.0          # m^3 of earth at start
BUILD_RATE = 1.2             # m/s raise rate at brush centre
DIG_RATE = 1.2               # m/s lower rate at brush centre
PANIC_FACTOR = 0.5           # tool speed multiplier during the flood
BRUSH_MIN, BRUSH_MAX = 1, 6

# Damage
HOUSE_FLOOD_DEPTH = 0.3      # m
HOUSE_FLOOD_TIME = 2.0       # s accumulated above the depth

# End of flood
DRAIN_TIMEOUT = 45.0         # s after T_END, force the result screen
DRAIN_VOLUME_FACTOR = 1.15   # "mostly drained" = volume below baseline * factor

# Houses: (x, y, size) with size 1 (single cell) or 2 (2x2 block), on the
# east floodplain.
HOUSES = [
    (85, 33, 2), (86, 40, 1), (79, 47, 2), (90, 50, 2), (84, 57, 1),
    (78, 64, 2), (92, 64, 1), (86, 72, 2), (80, 80, 1), (95, 78, 2),
    (88, 88, 2),
]


# ---------------------------------------------------------------------------
# Terrain
# ---------------------------------------------------------------------------
def river_center(y: np.ndarray | float) -> np.ndarray | float:
    """x position of the river centreline for row y (gentle meander)."""
    return 64.0 + 5.0 * np.sin(y * 2 * np.pi / 110.0) + 2.5 * np.sin(y * 2 * np.pi / 41.0 + 1.0)


def _smooth_noise(rng: np.random.Generator, h: int, w: int, scale: int) -> np.ndarray:
    """Value noise: random coarse grid bilinearly upsampled, range ~[-1, 1]."""
    gh, gw = h // scale + 2, w // scale + 2
    coarse = rng.uniform(-1.0, 1.0, size=(gh, gw))
    ys = np.arange(h) / scale
    xs = np.arange(w) / scale
    y0, x0 = ys.astype(int), xs.astype(int)
    ty, tx = (ys - y0)[:, None], (xs - x0)[None, :]
    ty, tx = ty * ty * (3 - 2 * ty), tx * tx * (3 - 2 * tx)  # smoothstep
    a = coarse[y0][:, x0]
    b = coarse[y0][:, x0 + 1]
    c = coarse[y0 + 1][:, x0]
    d = coarse[y0 + 1][:, x0 + 1]
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty


def generate_terrain() -> tuple[np.ndarray, np.ndarray]:
    """Return (terrain[h, w] in m, house_id[h, w] with -1 for no house)."""
    rng = np.random.default_rng(SEED)
    yy, xx = np.mgrid[0:GRID_H, 0:GRID_W].astype(np.float64)
    cx = river_center(yy)
    dxr = xx - cx                     # signed distance from river centre (cells)
    fp = FLOODPLAIN_Z_NORTH - VALLEY_SLOPE * yy

    # East floodplain: flat-ish, tilting slowly up away from the river, with a
    # shallow basin (old backswamp) where the town sits. Water that gets over
    # the bank pools there instead of running straight back to the river.
    east = fp + FLOODPLAIN_TILT * np.clip(dxr - CHANNEL_HALF_WIDTH, 0, None)
    bx, by = (xx - BASIN_CX) / BASIN_RX, (yy - BASIN_CY) / BASIN_RY
    east = east - BASIN_DEPTH * np.exp(-(bx * bx + by * by) ** 2)
    # Low spot in the east bank: where the river spills over first.
    gap = np.exp(-((yy - GAP_Y) / GAP_HALF_LEN) ** 2) * (dxr < CHANNEL_HALF_WIDTH + CHANNEL_BANK_WIDTH + 6)
    east = east - GAP_DEPTH * gap
    # West side: a higher terrace, so the flood prefers the town side.
    west_rise = np.clip((-dxr - CHANNEL_HALF_WIDTH - CHANNEL_BANK_WIDTH) / 4.0, 0, 1)
    west = fp + WEST_TERRACE * west_rise
    z = np.where(dxr >= 0, east, west)

    # Hills at the east and west edges (smooth ramps).
    west_hill = np.clip((26.0 - xx) / 22.0, 0, 1) ** 1.6
    east_hill = np.clip((xx - 108.0) / 20.0, 0, 1) ** 1.6
    z = z + HILL_HEIGHT * (west_hill + east_hill)

    # Small-scale texture, stronger on the hills.
    noise = _smooth_noise(rng, GRID_H, GRID_W, 8) * 0.08 + _smooth_noise(rng, GRID_H, GRID_W, 24) * 0.12
    z = z + noise * (1.0 + 6.0 * (west_hill + east_hill))

    # River channel carved last: flat bed + cosine banks.
    adx = np.abs(dxr)
    t = np.clip((adx - CHANNEL_HALF_WIDTH) / CHANNEL_BANK_WIDTH, 0, 1)
    carve = CHANNEL_DEPTH * 0.5 * (1 + np.cos(np.pi * t))   # full depth in bed, 0 beyond bank
    bed = fp - CHANNEL_DEPTH
    z = np.where(adx < CHANNEL_HALF_WIDTH + CHANNEL_BANK_WIDTH, np.maximum(bed, z - carve), z)

    house_id = np.full((GRID_H, GRID_W), -1, dtype=np.int32)
    for i, (hx, hy, s) in enumerate(HOUSES):
        house_id[hy:hy + s, hx:hx + s] = i
    return z, house_id


# ---------------------------------------------------------------------------
# Hydrograph
# ---------------------------------------------------------------------------
def inflow_at(t_flood: float | None) -> float:
    """River inflow in m^3/s. t_flood is seconds since flood start, None = before."""
    if t_flood is None or t_flood <= 0.0 or t_flood >= T_END:
        return Q_BASE
    if t_flood < T_PEAK:
        s = math.sin(0.5 * math.pi * t_flood / T_PEAK)
    else:
        s = math.cos(0.5 * math.pi * (t_flood - T_PEAK) / (T_END - T_PEAK))
    return Q_BASE + (Q_PEAK - Q_BASE) * s * s


# ---------------------------------------------------------------------------
# Simulation state
# ---------------------------------------------------------------------------
@dataclass
class FloodSim:
    terrain: np.ndarray
    water: np.ndarray
    fL: np.ndarray
    fR: np.ndarray
    fT: np.ndarray
    fB: np.ndarray
    house_id: np.ndarray
    source_cols: np.ndarray          # x indices of inflow cells on row 0
    t_flood: float | None = None     # None during prep
    vol_in: float = 0.0              # m^3 added by the source
    vol_out: float = 0.0             # m^3 removed by the south sink
    vol_start: float = 0.0           # m^3 when accounting started
    house_wet: np.ndarray | None = None
    house_flooded: np.ndarray | None = None
    earth: float = EARTH_STOCK
    earth_used: float = 0.0

    # --- construction --------------------------------------------------------
    @classmethod
    def create(cls) -> "FloodSim":
        terrain, house_id = generate_terrain()
        zeros = lambda: np.zeros((GRID_H, GRID_W), dtype=np.float64)  # noqa: E731
        cx0 = river_center(0.0)
        cols = np.arange(int(math.ceil(cx0 - CHANNEL_HALF_WIDTH)), int(cx0 + CHANNEL_HALF_WIDTH) + 1)
        # Seed the channel with water so spin-up is quick.
        water = zeros()
        yy, xx = np.mgrid[0:GRID_H, 0:GRID_W]
        in_chan = np.abs(xx - river_center(yy)) < CHANNEL_HALF_WIDTH + CHANNEL_BANK_WIDTH
        # Uniform-flow estimate: Q = width * g * d * slope / friction  ->  d.
        width = 2 * CHANNEL_HALF_WIDTH + CHANNEL_BANK_WIDTH
        d0 = Q_BASE * FRICTION / (width * GRAVITY * PIPE_AREA_SCALE * VALLEY_SLOPE)
        level = FLOODPLAIN_Z_NORTH - VALLEY_SLOPE * yy - CHANNEL_DEPTH + d0
        water[in_chan] = np.clip(level - terrain, 0, None)[in_chan]
        sim = cls(terrain, water, zeros(), zeros(), zeros(), zeros(), house_id, cols)
        for _ in range(SPINUP_STEPS):
            sim.step()
        sim.reset_accounting()
        n = len(HOUSES)
        sim.house_wet = np.zeros(n)
        sim.house_flooded = np.zeros(n, dtype=bool)
        return sim

    def copy(self) -> "FloodSim":
        """Deep copy (used to keep a pristine steady-state snapshot for reset)."""
        c = FloodSim(**{k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in self.__dict__.items()})
        return c

    def reset_accounting(self) -> None:
        self.vol_in = self.vol_out = 0.0
        self.vol_start = self.total_volume()

    # --- water ---------------------------------------------------------------
    def total_volume(self) -> float:
        return float(self.water.sum()) * CELL_SIZE * CELL_SIZE

    def mass_error(self) -> float:
        """Volume drift not explained by source/sink (should be ~0)."""
        return self.total_volume() - (self.vol_start + self.vol_in - self.vol_out)

    def step(self) -> None:
        """Advance the water by one fixed timestep DT (virtual pipes)."""
        dt, g, dx = DT, GRAVITY, CELL_SIZE
        w, z = self.water, self.terrain

        # Source: add this step's inflow volume spread over the north river cells.
        q = inflow_at(self.t_flood)
        w[0, self.source_cols] += q * dt / (len(self.source_cols) * dx * dx)
        self.vol_in += q * dt
        if self.t_flood is not None:
            self.t_flood += dt

        H = z + w
        damp = 1.0 / (1.0 + FRICTION * dt)
        k = dt * g * PIPE_AREA_SCALE   # * face depth * dx (pipe area) / dx (pipe length)

        def pipe(f, dh, d_up):
            # Pipe area scales with the upwind depth: thin films move slowly.
            area_depth = np.maximum(d_up, MIN_FACE_DEPTH)
            return np.maximum(0.0, f * damp + k * area_depth * dh)

        # 1) Flux update from surface differences. Walls: west, east, north edges.
        dh = H[:, 1:] - H[:, :-1]                       # right minus left
        self.fL[:, 1:] = pipe(self.fL[:, 1:], dh, w[:, 1:])
        self.fL[:, 0] = 0.0
        self.fR[:, :-1] = pipe(self.fR[:, :-1], -dh, w[:, :-1])
        self.fR[:, -1] = 0.0
        dh = H[1:, :] - H[:-1, :]                       # lower row minus upper row
        self.fT[1:, :] = pipe(self.fT[1:, :], dh, w[1:, :])
        self.fT[0, :] = 0.0
        self.fB[:-1, :] = pipe(self.fB[:-1, :], -dh, w[:-1, :])
        # South edge: free outfall into a dry ghost row at the same terrain height.
        self.fB[-1, :] = pipe(self.fB[-1, :], w[-1, :], w[-1, :])

        # 2) Scale outflows so no cell sends more than it holds.
        out = self.fL + self.fR + self.fT + self.fB
        with np.errstate(divide="ignore", invalid="ignore"):
            scale = np.where(out > 0, np.minimum(1.0, w * dx * dx / (out * dt)), 0.0)
        self.fL *= scale
        self.fR *= scale
        self.fT *= scale
        self.fB *= scale
        out = out * scale

        # 3) Depth update from net flux.
        inflow = np.zeros_like(w)
        inflow[:, :-1] += self.fL[:, 1:]
        inflow[:, 1:] += self.fR[:, :-1]
        inflow[:-1, :] += self.fT[1:, :]
        inflow[1:, :] += self.fB[:-1, :]
        w += dt * (inflow - out) / (dx * dx)
        np.maximum(w, 0.0, out=w)   # guards round-off only (~1e-17)
        self.vol_out += dt * float(self.fB[-1, :].sum())

    # --- damage --------------------------------------------------------------
    def update_houses(self, dt: float) -> None:
        if self.house_wet is None:
            return
        mask = self.house_id >= 0
        ids = self.house_id[mask]
        depth = np.zeros(len(HOUSES))
        np.maximum.at(depth, ids, self.water[mask])
        wet = depth > HOUSE_FLOOD_DEPTH
        self.house_wet[wet] += dt
        self.house_flooded |= self.house_wet > HOUSE_FLOOD_TIME

    # --- player tools --------------------------------------------------------
    def apply_brush(self, cx: float, cy: float, radius: int, build: bool, dt: float, rate_mult: float) -> None:
        """Raise (build) or lower (dig) terrain around (cx, cy) in cell units."""
        r = radius + 0.5
        x0, x1 = max(0, int(cx - r)), min(GRID_W, int(cx + r) + 1)
        y0, y1 = max(0, int(cy - r)), min(GRID_H, int(cy + r) + 1)
        if x0 >= x1 or y0 >= y1:
            return
        yy, xx = np.mgrid[y0:y1, x0:x1]
        dist = np.hypot(xx + 0.5 - cx, yy + 0.5 - cy)
        weight = np.where(dist < r, 0.5 * (1 + np.cos(np.pi * dist / r)), 0.0)
        patch = self.terrain[y0:y1, x0:x1]
        area = CELL_SIZE * CELL_SIZE
        weight = np.where(self.house_id[y0:y1, x0:x1] >= 0, 0.0, weight)  # houses are untouchable
        if build:
            delta = weight * BUILD_RATE * rate_mult * dt
            need = float(delta.sum()) * area
            if need <= 0 or self.earth <= 0:
                return
            if need > self.earth:
                delta *= self.earth / need
                need = self.earth
            patch += delta
            self.earth -= need
            self.earth_used += need
        else:
            delta = np.minimum(weight * DIG_RATE * rate_mult * dt, np.maximum(patch - MIN_TERRAIN, 0.0))
            patch -= delta
            self.earth += float(delta.sum()) * area

    # --- phases --------------------------------------------------------------
    def start_flood(self) -> None:
        self.t_flood = 0.0

    def is_finished(self, baseline_volume: float) -> bool:
        if self.t_flood is None or self.t_flood < T_END:
            return False
        drained = self.total_volume() < baseline_volume * DRAIN_VOLUME_FACTOR
        return drained or self.t_flood > T_END + DRAIN_TIMEOUT

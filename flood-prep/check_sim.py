"""Headless acceptance check for the simulation (no pygame needed).

Runs the full scenario twice: once with no player action, once with a scripted
levee along the east bank, and prints houses flooded, mass error and stability.

    python check_sim.py
"""
import time

import numpy as np

import sim


def run(levee: bool) -> None:
    t0 = time.perf_counter()
    s = sim.FloodSim.create()
    t_create = time.perf_counter() - t0
    baseline = s.total_volume()
    gauge_y = int(sim.GAP_Y)
    gx = int(round(sim.river_center(gauge_y)))
    normal = s.terrain[gauge_y, gx] + s.water[gauge_y, gx]

    if levee:
        # Trace the east bank with a radius-2 brush, building in several passes.
        for _ in range(8):
            for y in range(20, 112):
                x = sim.river_center(y) + sim.CHANNEL_HALF_WIDTH + sim.CHANNEL_BANK_WIDTH + 2
                s.apply_brush(x, y + 0.5, 2, True, 0.05, 1.0)

    s.start_flood()
    peak = normal
    max_depth = 0.0
    steps = 0
    t0 = time.perf_counter()
    while not s.is_finished(baseline):
        s.step()
        s.update_houses(sim.DT)
        steps += 1
        peak = max(peak, s.terrain[gauge_y, gx] + s.water[gauge_y, gx])
        max_depth = max(max_depth, float(s.water.max()))
        assert np.isfinite(s.water).all(), "NaN/inf in water"
        assert s.water.min() >= 0, "negative depth"
    t_run = time.perf_counter() - t0
    print(f"--- {'levee' if levee else 'no action'} ---")
    print(f"create+spinup {t_create:.2f}s, {steps} steps in {t_run:.2f}s ({1000 * t_run / steps:.3f} ms/step)")
    print(f"earth used {s.earth_used:.0f} / {sim.EARTH_STOCK:.0f} m^3")
    print(f"ended at t={s.t_flood:.1f}s, volume {s.total_volume():.1f} (baseline {baseline:.1f})")
    print(f"peak rise at gauge +{peak - normal:.2f} m, max depth {max_depth:.2f} m")
    print(f"in {s.vol_in:.1f}  out {s.vol_out:.1f}  mass error {s.mass_error():.2e} m^3")
    print(f"houses flooded {int(s.house_flooded.sum())}/{len(sim.HOUSES)}: {np.nonzero(s.house_flooded)[0].tolist()}")


if __name__ == "__main__":
    run(levee=False)
    run(levee=True)

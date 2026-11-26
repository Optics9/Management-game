import { describe, expect, it } from 'vitest';
import { DT } from '../src/sim/config';
import { World } from '../src/sim/world';

const run = (world: World, seconds: number, onTick?: () => void): void => {
  const ticks = Math.round(seconds / DT);
  for (let i = 0; i < ticks; i++) {
    world.step();
    onTick?.();
  }
};

describe('outpost simulation', () => {
  it('is deterministic for a given seed', () => {
    const a = new World(42);
    const b = new World(42);
    run(a, 300);
    run(b, 300);
    expect(a.credits).toBe(b.credits);
    expect(a.stats.visits).toBe(b.stats.visits);
    expect(a.ships.map((s) => [s.id, s.state])).toEqual(b.ships.map((s) => [s.id, s.state]));
  });

  it('serves ships through the full dock-trade-depart loop', () => {
    const w = new World(7);
    run(w, 600);
    expect(w.stats.visits).toBeGreaterThan(10);
    expect(w.stats.fees).toBeGreaterThan(0);
  });

  it('never double-books a bay and never mixes up occupants', () => {
    const w = new World(99);
    run(w, 900, () => {
      const claimed = w.bays.filter((b) => b.occupant !== null).map((b) => b.occupant);
      expect(new Set(claimed).size).toBe(claimed.length);
      for (const bay of w.bays) {
        if (bay.occupant === null) continue;
        const ship = w.ships.find((s) => s.id === bay.occupant);
        expect(ship).toBeDefined();
        expect(ship!.bayId).toBe(bay.id);
      }
    });
  });

  it('only places ships in bays at least as large as the ship', () => {
    const rank = { small: 0, medium: 1, large: 2 } as const;
    const w = new World(5);
    run(w, 900, () => {
      for (const ship of w.ships) {
        const bay = w.bayFor(ship);
        if (bay) expect(rank[bay.size]).toBeGreaterThanOrEqual(rank[ship.cls.size]);
      }
    });
  });

  it('keeps stock non-negative and removes departed ships', () => {
    const w = new World(3);
    run(w, 1200, () => {
      expect(w.stock.ore).toBeGreaterThanOrEqual(0);
      expect(w.stock.fuel).toBeGreaterThanOrEqual(0);
    });
    expect(w.ships.length).toBeLessThanOrEqual(16);
    expect(w.ships.every((s) => s.alive)).toBe(true);
  });
});

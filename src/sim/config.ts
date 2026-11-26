/** Tunable constants and static data for the simulation. */

export const TICK_RATE = 20;
export const DT = 1 / TICK_RATE;
/** Simulated seconds per in-game day. */
export const DAY_SECONDS = 240;

export type ShipSize = 'small' | 'medium' | 'large';
export const SIZE_RANK: Record<ShipSize, number> = { small: 0, medium: 1, large: 2 };

export interface ShipClass {
  id: string;
  name: string;
  size: ShipSize;
  length: number;
  width: number;
  maxSpeed: number;
  accel: number;
  /** Radians per second. */
  turnRate: number;
  cargo: number;
  spawnWeight: number;
}

export const SHIP_CLASSES: readonly ShipClass[] = [
  {
    id: 'shuttle',
    name: 'Scrapper Shuttle',
    size: 'small',
    length: 24,
    width: 16,
    maxSpeed: 110,
    accel: 60,
    turnRate: 3.0,
    cargo: 20,
    spawnWeight: 45,
  },
  {
    id: 'freighter',
    name: 'Rustback Freighter',
    size: 'medium',
    length: 48,
    width: 26,
    maxSpeed: 80,
    accel: 35,
    turnRate: 1.8,
    cargo: 60,
    spawnWeight: 40,
  },
  {
    id: 'hauler',
    name: 'Deepline Hauler',
    size: 'large',
    length: 80,
    width: 38,
    maxSpeed: 55,
    accel: 20,
    turnRate: 1.1,
    cargo: 150,
    spawnWeight: 15,
  },
];

export type GoodId = 'ore' | 'fuel';

export interface GoodDef {
  id: GoodId;
  name: string;
  basePrice: number;
  /** Stock level at which the price equals the base price. */
  target: number;
  color: string;
}

export const GOODS: Record<GoodId, GoodDef> = {
  ore: { id: 'ore', name: 'Raw Ore', basePrice: 40, target: 300, color: '#d98c3a' },
  fuel: { id: 'fuel', name: 'Fuel Cells', basePrice: 55, target: 300, color: '#3fd0c9' },
};

export const GOOD_IDS: readonly GoodId[] = ['ore', 'fuel'];

// Economy
export const STARTING_CREDITS = 5000;
export const STARTING_STOCK: Record<GoodId, number> = { ore: 220, fuel: 180 };
export const DOCK_FEE = 20;
/** Station pays this fraction of market price when buying, charges this fraction extra when selling. */
export const BUY_MARGIN = 0.9;
export const SELL_MARGIN = 1.1;
/** Placeholder refinery: one ore becomes one fuel cell this often (seconds). */
export const REFINE_INTERVAL = 1.0;

// Geometry (world units)
export const CORE_R = 70;
export const RING_R = 150;
export const BAY_R = 225;
export const APPROACH_R = 345;
export const ORBIT_R = 430;
export const HOLD_R = 580;
export const QUEUE_SPACING = 60;
export const SPAWN_R = 1500;
export const EXIT_R = 1700;

/** Bay layout, clockwise from the top. */
export const BAY_DEFS: readonly { id: string; size: ShipSize }[] = [
  { id: 'S1', size: 'small' },
  { id: 'M1', size: 'medium' },
  { id: 'L1', size: 'large' },
  { id: 'M2', size: 'medium' },
  { id: 'S2', size: 'small' },
];

/** Directions ships arrive from (radians). */
export const LANE_ANGLES: readonly number[] = [Math.PI * 1.15, Math.PI * 1.8, Math.PI * 0.45];

// Traffic
export const MAX_SHIPS = 16;
export const SPAWN_INTERVAL: readonly [number, number] = [6, 12];

export const SHIP_NAME_WORDS: readonly string[] = [
  'Cinder',
  'Rust',
  'Ember',
  'Slag',
  'Vesper',
  'Grit',
  'Hollow',
  'Drift',
  'Anvil',
  'Kestrel',
  'Ash',
  'Tallow',
];

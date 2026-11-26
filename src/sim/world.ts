import {
  APPROACH_R,
  BAY_DEFS,
  BAY_R,
  BUY_MARGIN,
  DOCK_FEE,
  DT,
  EXIT_R,
  GOODS,
  HOLD_R,
  LANE_ANGLES,
  MAX_SHIPS,
  ORBIT_R,
  QUEUE_SPACING,
  REFINE_INTERVAL,
  SELL_MARGIN,
  SHIP_CLASSES,
  SHIP_NAME_WORDS,
  SIZE_RANK,
  SPAWN_INTERVAL,
  SPAWN_R,
  STARTING_CREDITS,
  STARTING_STOCK,
  type GoodId,
  type ShipClass,
  type ShipSize,
} from './config';
import { Rng } from './rng';

export interface Vec {
  x: number;
  y: number;
}

export type ShipState = 'queued' | 'docking' | 'servicing' | 'undocking' | 'outbound';
/** deliver: brings ore to sell to the outpost. buy: wants fuel from the outpost. */
export type Role = 'deliver' | 'buy';

export interface Bay {
  id: string;
  size: ShipSize;
  /** Direction from the station centre to the bay (radians). */
  angle: number;
  pos: Vec;
  approach: Vec;
  /** Id of the ship that has reserved or occupies this bay. */
  occupant: number | null;
}

export interface Ship {
  id: number;
  name: string;
  cls: ShipClass;
  role: Role;
  good: GoodId;
  /** Units carried (deliver) or wanted (buy). */
  quantity: number;
  /** Visual cargo fill, 0..1. */
  load: number;
  state: ShipState;
  lane: number;
  bayId: string | null;
  route: Vec[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  /** Previous-tick pose, for render interpolation. */
  px: number;
  py: number;
  ph: number;
  /** 0..1 forward engine output, for rendering. */
  thrust: number;
  timer: number;
  serviceTotal: number;
  alive: boolean;
}

export interface LogEntry {
  time: number;
  text: string;
  kind: 'info' | 'trade' | 'warn';
}

export const angleDiff = (from: number, to: number): number => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

const polar = (angle: number, radius: number): Vec => ({
  x: Math.cos(angle) * radius,
  y: Math.sin(angle) * radius,
});

export const lanePoint = (lane: number, radius: number): Vec => polar(LANE_ANGLES[lane]!, radius);

export const priceFactor = (good: GoodId, stock: number): number => {
  const target = GOODS[good].target;
  const f = 1 + (0.5 * (target - stock)) / target;
  return Math.min(1.8, Math.max(0.6, f));
};

export class World {
  tick = 0;
  time = 0;
  credits = STARTING_CREDITS;
  stock: Record<GoodId, number> = { ...STARTING_STOCK };
  bays: Bay[];
  ships: Ship[] = [];
  log: LogEntry[] = [];
  stats = { visits: 0, revenue: 0, spend: 0, fees: 0 };

  private rng: Rng;
  private nextId = 1;
  private nextSpawnAt: number;
  private refineTimer = 0;

  constructor(seed = 1337) {
    this.rng = new Rng(seed);
    this.bays = BAY_DEFS.map((def, i) => {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / BAY_DEFS.length;
      return {
        id: def.id,
        size: def.size,
        angle,
        pos: polar(angle, BAY_R),
        approach: polar(angle, APPROACH_R),
        occupant: null,
      };
    });
    this.nextSpawnAt = 1;
    this.addLog('Outpost systems online. Awaiting traffic.', 'info');
  }

  price(good: GoodId): number {
    return GOODS[good].basePrice * priceFactor(good, this.stock[good]);
  }

  /** What the outpost pays per unit when buying. */
  buyPrice(good: GoodId): number {
    return this.price(good) * BUY_MARGIN;
  }

  /** What the outpost charges per unit when selling. */
  sellPrice(good: GoodId): number {
    return this.price(good) * SELL_MARGIN;
  }

  bayFor(ship: Ship): Bay | null {
    return this.bays.find((b) => b.id === ship.bayId) ?? null;
  }

  addLog(text: string, kind: LogEntry['kind'] = 'info'): void {
    this.log.push({ time: this.time, text, kind });
    if (this.log.length > 60) this.log.shift();
  }

  step(): void {
    this.tick++;
    this.time += DT;

    this.trySpawn();
    this.refine();
    this.updateQueue();
    this.assignBays();
    for (const ship of this.ships) this.updateShip(ship);
    this.ships = this.ships.filter((s) => s.alive);
  }

  // --- Spawning ---------------------------------------------------------

  private trySpawn(): void {
    if (this.time < this.nextSpawnAt) return;
    this.nextSpawnAt = this.time + this.rng.range(SPAWN_INTERVAL[0], SPAWN_INTERVAL[1]);
    if (this.ships.length >= MAX_SHIPS) return;

    const cls = this.rng.weighted(SHIP_CLASSES, (c) => c.spawnWeight);
    // Visitors react to prices: high ore price draws suppliers, cheap fuel draws buyers.
    const wDeliver = priceFactor('ore', this.stock.ore);
    const wBuy = 1 / priceFactor('fuel', this.stock.fuel);
    const role: Role = this.rng.next() < wDeliver / (wDeliver + wBuy) ? 'deliver' : 'buy';
    const lane = this.rng.int(0, LANE_ANGLES.length - 1);
    const start = lanePoint(lane, SPAWN_R);
    const quantity = Math.max(5, Math.round(cls.cargo * this.rng.range(0.6, 1)));

    const ship: Ship = {
      id: this.nextId++,
      name: `${this.rng.pick(SHIP_NAME_WORDS)}-${this.rng.int(100, 999)}`,
      cls,
      role,
      good: role === 'deliver' ? 'ore' : 'fuel',
      quantity,
      load: role === 'deliver' ? 1 : 0,
      state: 'queued',
      lane,
      bayId: null,
      route: [],
      x: start.x,
      y: start.y,
      vx: 0,
      vy: 0,
      heading: Math.atan2(-start.y, -start.x),
      px: start.x,
      py: start.y,
      ph: Math.atan2(-start.y, -start.x),
      thrust: 0,
      timer: 0,
      serviceTotal: 0,
      alive: true,
    };
    // Arrive already moving at cruise speed.
    ship.vx = Math.cos(ship.heading) * cls.maxSpeed;
    ship.vy = Math.sin(ship.heading) * cls.maxSpeed;
    this.ships.push(ship);
  }

  private refine(): void {
    this.refineTimer += DT;
    if (this.refineTimer < REFINE_INTERVAL) return;
    this.refineTimer = 0;
    if (this.stock.ore >= 1) {
      this.stock.ore -= 1;
      this.stock.fuel += 1;
    }
  }

  // --- Queue and bay assignment ----------------------------------------

  /** Queued ships form a line along their lane; each steers to its slot. */
  private updateQueue(): void {
    for (let lane = 0; lane < LANE_ANGLES.length; lane++) {
      const line = this.ships
        .filter((s) => s.state === 'queued' && s.lane === lane)
        .sort((a, b) => a.id - b.id);
      line.forEach((ship, slot) => {
        ship.route = [lanePoint(lane, HOLD_R + slot * QUEUE_SPACING)];
      });
    }
  }

  private hasArrivedInQueue(ship: Ship): boolean {
    const target = ship.route[0];
    if (!target) return false;
    return Math.hypot(target.x - ship.x, target.y - ship.y) < 45;
  }

  private assignBays(): void {
    const waiting = this.ships
      .filter((s) => s.state === 'queued' && this.hasArrivedInQueue(s))
      .sort((a, b) => a.id - b.id);
    for (const ship of waiting) {
      const rank = SIZE_RANK[ship.cls.size];
      const bay = this.bays
        .filter((b) => b.occupant === null && SIZE_RANK[b.size] >= rank)
        .sort((a, b) => SIZE_RANK[a.size] - SIZE_RANK[b.size])[0];
      if (!bay) continue;
      bay.occupant = ship.id;
      ship.bayId = bay.id;
      ship.state = 'docking';
      ship.route = this.dockingRoute(ship, bay);
      this.addLog(`${ship.name} cleared to dock at bay ${bay.id}.`, 'info');
    }
  }

  /** Swing round the station on the orbit lane, then in via the approach point. */
  private dockingRoute(ship: Ship, bay: Bay): Vec[] {
    const from = Math.atan2(ship.y, ship.x);
    const diff = angleDiff(from, bay.angle);
    const steps = Math.max(1, Math.ceil(Math.abs(diff) / (Math.PI / 9)));
    const route: Vec[] = [];
    for (let i = 1; i <= steps; i++) {
      route.push(polar(from + (diff * i) / steps, ORBIT_R));
    }
    route.push(bay.approach, bay.pos);
    return route;
  }

  // --- Ship movement and state machine ---------------------------------

  private updateShip(ship: Ship): void {
    ship.px = ship.x;
    ship.py = ship.y;
    ship.ph = ship.heading;

    if (ship.state === 'servicing') {
      this.serviceShip(ship);
      return;
    }

    const wp = ship.route[0];
    if (!wp) {
      ship.thrust = 0;
      return;
    }

    const cls = ship.cls;
    const dx = wp.x - ship.x;
    const dy = wp.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const isLast = ship.route.length === 1;
    const bay = this.bayFor(ship);

    let maxSpeed = cls.maxSpeed;
    if (ship.state === 'docking' && ship.route.length <= 2) maxSpeed *= 0.4;
    if (ship.state === 'undocking') maxSpeed *= 0.35;

    // Slow down for the final waypoint when we mean to stop there.
    let desired = maxSpeed;
    if (isLast && (ship.state === 'queued' || ship.state === 'docking')) {
      desired = Math.min(maxSpeed, dist * 1.3 + 2);
    }

    // Heading target
    const speed = Math.hypot(ship.vx, ship.vy);
    let targetHeading = ship.heading;
    const nearDock = ship.state === 'docking' && isLast && dist < 110 && bay;
    if (nearDock) {
      targetHeading = bay.angle + Math.PI;
    } else if (ship.state === 'undocking' && bay) {
      targetHeading = bay.angle + Math.PI; // back out nose-first toward the station
    } else if (ship.state === 'queued' && isLast && dist < 45) {
      targetHeading = Math.atan2(-ship.y, -ship.x);
    } else if (dist > 1) {
      targetHeading = Math.atan2(dy, dx);
    } else if (speed > 6) {
      targetHeading = Math.atan2(ship.vy, ship.vx);
    }
    const err = angleDiff(ship.heading, targetHeading);
    const maxTurn = cls.turnRate * DT;
    ship.heading += Math.max(-maxTurn, Math.min(maxTurn, err));

    // Don't charge off sideways while still swinging round to face the way we're going.
    const free = ship.state !== 'undocking' && !nearDock;
    if (free) desired *= 0.3 + 0.7 * Math.max(0, Math.cos(angleDiff(ship.heading, Math.atan2(dy, dx))));

    // Accelerate toward desired velocity.
    const dirX = dist > 0.001 ? dx / dist : 0;
    const dirY = dist > 0.001 ? dy / dist : 0;
    const dvx = dirX * desired - ship.vx;
    const dvy = dirY * desired - ship.vy;
    const dvLen = Math.hypot(dvx, dvy);
    const maxDv = cls.accel * DT;
    const k = dvLen > maxDv ? maxDv / dvLen : 1;
    ship.vx += dvx * k;
    ship.vy += dvy * k;
    ship.x += ship.vx * DT;
    ship.y += ship.vy * DT;

    const fwd = Math.cos(ship.heading) * ship.vx + Math.sin(ship.heading) * ship.vy;
    ship.thrust = fwd > 1 ? Math.min(1, (desired / cls.maxSpeed) * 0.85 + (dvLen > 0.2 ? 0.25 : 0)) : 0;

    this.checkWaypoint(ship, wp, bay);
  }

  private checkWaypoint(ship: Ship, wp: Vec, bay: Bay | null): void {
    const dist = Math.hypot(wp.x - ship.x, wp.y - ship.y);
    const isLast = ship.route.length === 1;
    const speed = Math.hypot(ship.vx, ship.vy);
    const passRadius = Math.max(35, ship.cls.length);

    switch (ship.state) {
      case 'queued':
        if (!isLast && dist < passRadius) ship.route.shift();
        break;
      case 'docking':
        if (!isLast) {
          if (dist < passRadius) ship.route.shift();
        } else if (dist < 2.5 && speed < 8 && bay) {
          this.beginService(ship, bay);
        }
        break;
      case 'undocking':
        if (dist < 6 && bay) {
          // Clear of the pad: free the bay and head outward.
          bay.occupant = null;
          ship.bayId = null;
          ship.state = 'outbound';
          const exit = polar(bay.angle, EXIT_R);
          ship.route = [polar(bay.angle, ORBIT_R), exit];
        }
        break;
      case 'outbound':
        if (!isLast && dist < passRadius) ship.route.shift();
        else if (isLast && dist < 40) ship.alive = false;
        break;
      default:
        break;
    }
  }

  private beginService(ship: Ship, bay: Bay): void {
    ship.state = 'servicing';
    ship.x = bay.pos.x;
    ship.y = bay.pos.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.heading = bay.angle + Math.PI;
    ship.thrust = 0;
    ship.route = [];
    ship.serviceTotal = 6 + (ship.quantity / 150) * 8;
    ship.timer = ship.serviceTotal;
    this.addLog(`${ship.name} docked at ${bay.id}. ${ship.role === 'deliver' ? 'Unloading' : 'Loading'} ${ship.quantity} ${GOODS[ship.good].name}.`);
  }

  private serviceShip(ship: Ship): void {
    ship.timer -= DT;
    const progress = 1 - Math.max(0, ship.timer) / ship.serviceTotal;
    ship.load = ship.role === 'deliver' ? 1 - progress : progress;
    if (ship.timer > 0) return;

    this.completeTrade(ship);
    const bay = this.bayFor(ship);
    ship.state = 'undocking';
    ship.route = bay ? [bay.approach] : [];
    this.stats.visits++;
  }

  private completeTrade(ship: Ship): void {
    const good = ship.good;
    const name = GOODS[good].name;
    this.credits += DOCK_FEE;
    this.stats.fees += DOCK_FEE;
    this.stats.revenue += DOCK_FEE;

    if (ship.role === 'deliver') {
      const unit = this.buyPrice(good);
      const qty = Math.max(0, Math.min(ship.quantity, Math.floor(this.credits / unit)));
      const cost = qty * unit;
      this.credits -= cost;
      this.stock[good] += qty;
      this.stats.spend += cost;
      ship.load = qty < ship.quantity ? (ship.quantity - qty) / ship.quantity : 0;
      this.addLog(
        qty < ship.quantity
          ? `${ship.name}: bought only ${qty}/${ship.quantity} ${name} (low credits).`
          : `${ship.name}: bought ${qty} ${name} for ${Math.round(cost)}cr.`,
        qty < ship.quantity ? 'warn' : 'trade',
      );
    } else {
      const unit = this.sellPrice(good);
      const qty = Math.min(ship.quantity, Math.floor(this.stock[good]));
      const income = qty * unit;
      this.credits += income;
      this.stock[good] -= qty;
      this.stats.revenue += income;
      ship.load = qty > 0 ? qty / ship.quantity : 0;
      this.addLog(
        qty < ship.quantity
          ? `${ship.name}: only ${qty}/${ship.quantity} ${name} available.`
          : `${ship.name}: sold ${qty} ${name} for ${Math.round(income)}cr.`,
        qty < ship.quantity ? 'warn' : 'trade',
      );
    }
  }
}


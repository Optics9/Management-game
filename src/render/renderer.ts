import {
  APPROACH_R,
  BAY_R,
  CORE_R,
  EXIT_R,
  GOODS,
  HOLD_R,
  LANE_ANGLES,
  ORBIT_R,
  QUEUE_SPACING,
  RING_R,
  SPAWN_R,
  type ShipSize,
} from '../sim/config';
import { angleDiff, type Bay, type Ship, type World } from '../sim/world';
import { Rng } from '../sim/rng';
import type { Camera } from './camera';
import { C } from './palette';

interface Star {
  x: number;
  y: number;
  size: number;
  phase: number;
  warm: boolean;
}

interface Greeble {
  angle: number;
  radius: number;
  w: number;
  h: number;
  lit: boolean;
}

interface Pose {
  x: number;
  y: number;
  h: number;
}

const TRAIL_LEN = 26;
const TRAIL_SPACING = 4;

const PAD: Record<ShipSize, { len: number; wid: number }> = {
  small: { len: 36, wid: 26 },
  medium: { len: 58, wid: 38 },
  large: { len: 94, wid: 54 },
};

export class Renderer {
  width = 0;
  height = 0;
  selectedId: number | null = null;

  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private layers: Star[][];
  private greebles: Greeble[];
  private trails = new Map<number, { x: number; y: number }[]>();

  constructor(
    private canvas: HTMLCanvasElement,
    private world: World,
    private camera: Camera,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas not supported');
    this.ctx = ctx;

    const rng = new Rng(9001);
    this.layers = [0, 1, 2].map((layer) =>
      Array.from({ length: 140 + layer * 60 }, () => ({
        x: rng.next(),
        y: rng.next(),
        size: 0.4 + layer * 0.45 + rng.next() * 0.5,
        phase: rng.next() * Math.PI * 2,
        warm: rng.next() < 0.25,
      })),
    );
    this.greebles = Array.from({ length: 70 }, () => ({
      angle: rng.next() * Math.PI * 2,
      radius: RING_R + rng.range(-11, 11),
      w: rng.range(5, 15),
      h: rng.range(2.5, 6),
      lit: rng.next() < 0.35,
    }));
  }

  resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  /** Smoothly-interpolated pose of a ship between sim ticks. */
  private pose(ship: Ship, alpha: number): Pose {
    return {
      x: ship.px + (ship.x - ship.px) * alpha,
      y: ship.py + (ship.y - ship.py) * alpha,
      h: ship.ph + angleDiff(ship.ph, ship.heading) * alpha,
    };
  }

  /** Find the ship nearest a screen point, if any is close enough. */
  pickShip(sx: number, sy: number, alpha: number): Ship | null {
    const w = this.camera.screenToWorld(sx, sy, this.width, this.height);
    let best: Ship | null = null;
    let bestD = Infinity;
    for (const ship of this.world.ships) {
      const p = this.pose(ship, alpha);
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      const reach = Math.max(ship.cls.length * 0.7, 14 / this.camera.zoom);
      if (d < reach && d < bestD) {
        best = ship;
        bestD = d;
      }
    }
    return best;
  }

  render(alpha: number, now: number): void {
    const { ctx, camera, dpr } = this;
    const t = now / 1000;
    if (this.canvas.width !== Math.round(this.canvas.clientWidth * dpr)) this.resize();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawBackground(t);

    const z = camera.zoom;
    ctx.setTransform(
      dpr * z,
      0,
      0,
      dpr * z,
      dpr * (this.width / 2 - camera.x * z),
      dpr * (this.height / 2 - camera.y * z),
    );

    this.drawZones(t);
    this.drawStation(t);
    this.updateTrails(alpha);
    this.drawTrails();
    for (const ship of this.world.ships) this.drawShip(ship, this.pose(ship, alpha), t);
    this.drawSelection(alpha, t);
    this.drawLabels();
  }

  // --- Background -------------------------------------------------------

  private drawBackground(t: number): void {
    const { ctx, width: w, height: h, dpr, camera } = this;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);

    // Faint nebula wash, drifting very slowly with the camera.
    const nebula = (fx: number, fy: number, r: number, color: string, f: number) => {
      const cx = (((fx * w - camera.x * camera.zoom * f) % (w * 1.4)) + w * 1.4) % (w * 1.4) - w * 0.2;
      const cy = (((fy * h - camera.y * camera.zoom * f) % (h * 1.4)) + h * 1.4) % (h * 1.4) - h * 0.2;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    const r = Math.max(w, h);
    nebula(0.2, 0.3, r * 0.7, 'rgba(28,111,107,0.10)', 0.04);
    nebula(0.8, 0.7, r * 0.6, 'rgba(138,90,28,0.09)', 0.06);

    this.layers.forEach((stars, i) => {
      const f = 0.05 + i * 0.1;
      for (const s of stars) {
        const x = (((s.x * w - camera.x * camera.zoom * f) % w) + w) % w;
        const y = (((s.y * h - camera.y * camera.zoom * f) % h) + h) % h;
        const tw = 0.55 + 0.45 * Math.sin(t * (0.6 + i * 0.4) + s.phase);
        ctx.fillStyle = s.warm ? `rgba(255,214,160,${0.5 * tw})` : `rgba(190,230,240,${0.55 * tw})`;
        ctx.fillRect(x, y, s.size, s.size);
      }
    });
    ctx.restore();
  }

  // --- World-space zones and lanes ---------------------------------------

  private drawZones(t: number): void {
    const { ctx, camera } = this;
    const lw = 1 / camera.zoom;
    ctx.save();
    ctx.lineWidth = lw;

    // Orbit lane and control-zone rings.
    ctx.setLineDash([10 * lw * 3, 14 * lw * 3]);
    ctx.lineDashOffset = -t * 6;
    ctx.strokeStyle = C.amberGlow + '0.10)';
    ctx.beginPath();
    ctx.arc(0, 0, ORBIT_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = C.tealGlow + '0.07)';
    ctx.beginPath();
    ctx.arc(0, 0, HOLD_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Approach lanes.
    for (let i = 0; i < LANE_ANGLES.length; i++) {
      const a = LANE_ANGLES[i]!;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      ctx.strokeStyle = C.tealGlow + '0.10)';
      ctx.setLineDash([18 * lw * 3, 12 * lw * 3]);
      ctx.beginPath();
      ctx.moveTo(cos * HOLD_R, sin * HOLD_R);
      ctx.lineTo(cos * SPAWN_R, sin * SPAWN_R);
      ctx.stroke();
      ctx.setLineDash([]);

      // Holding-slot markers.
      for (let s = 0; s < 6; s++) {
        const r = HOLD_R + s * QUEUE_SPACING;
        ctx.fillStyle = C.tealGlow + (s === 0 ? '0.55)' : '0.22)');
        ctx.fillRect(cos * r - 2.5, sin * r - 2.5, 5, 5);
      }
    }

    // Outbound lane stubs.
    for (const bay of this.world.bays) {
      ctx.strokeStyle = C.amberGlow + '0.06)';
      ctx.setLineDash([6 * lw * 3, 16 * lw * 3]);
      ctx.beginPath();
      ctx.moveTo(Math.cos(bay.angle) * ORBIT_R, Math.sin(bay.angle) * ORBIT_R);
      ctx.lineTo(Math.cos(bay.angle) * EXIT_R, Math.sin(bay.angle) * EXIT_R);
      ctx.stroke();
    }
    ctx.restore();
  }

  // --- Station -----------------------------------------------------------

  private drawStation(t: number): void {
    const { ctx, camera } = this;
    const lw = 1 / camera.zoom;
    const bays = this.world.bays;

    // Soft ambient glow.
    const glow = ctx.createRadialGradient(0, 0, CORE_R * 0.5, 0, 0, BAY_R * 1.5);
    glow.addColorStop(0, C.amberGlow + '0.14)');
    glow.addColorStop(0.6, C.tealGlow + '0.03)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, BAY_R * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Spokes and arms.
    for (const bay of bays) {
      ctx.save();
      ctx.rotate(bay.angle);
      ctx.fillStyle = C.hullMid;
      ctx.strokeStyle = C.hullLight;
      ctx.lineWidth = lw * 1.2;
      ctx.fillRect(CORE_R - 4, -6, RING_R - CORE_R + 8, 12);
      ctx.strokeRect(CORE_R - 4, -6, RING_R - CORE_R + 8, 12);
      ctx.fillStyle = C.hull;
      ctx.fillRect(RING_R, -9, BAY_R - RING_R - 6, 18);
      ctx.strokeRect(RING_R, -9, BAY_R - RING_R - 6, 18);
      // Conduit lights along the arm.
      for (let i = 0; i < 4; i++) {
        const on = (Math.floor(t * 3) + i) % 4 === 0;
        ctx.fillStyle = on ? C.amber : C.amberDim;
        ctx.fillRect(RING_R + 8 + i * 12, -1.5, 5, 3);
      }
      ctx.restore();
    }

    // Outer ring: thick hull band with inner and outer rim.
    ctx.lineWidth = 22;
    ctx.strokeStyle = C.hull;
    ctx.beginPath();
    ctx.arc(0, 0, RING_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = lw * 1.4;
    ctx.strokeStyle = C.hullLight;
    for (const r of [RING_R - 11, RING_R + 11]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Segment seams.
    ctx.strokeStyle = C.bg;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (RING_R - 11), Math.sin(a) * (RING_R - 11));
      ctx.lineTo(Math.cos(a) * (RING_R + 11), Math.sin(a) * (RING_R + 11));
      ctx.stroke();
    }
    // Greebles and windows.
    for (const g of this.greebles) {
      ctx.save();
      ctx.rotate(g.angle);
      ctx.translate(g.radius, 0);
      ctx.fillStyle = g.lit ? C.amber : C.hullLight;
      ctx.globalAlpha = g.lit ? 0.55 + 0.35 * Math.sin(t * 1.3 + g.angle * 9) : 1;
      ctx.fillRect(-g.h / 2, -g.w / 2, g.h, g.w);
      ctx.restore();
    }

    // Core.
    const core = ctx.createRadialGradient(0, 0, 8, 0, 0, CORE_R);
    core.addColorStop(0, '#2a323d');
    core.addColorStop(1, '#10141a');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, CORE_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = C.amberDim;
    ctx.lineWidth = lw * 2.2;
    ctx.stroke();

    // Rotating teal hex and counter-rotating amber ring.
    ctx.save();
    ctx.rotate(t * 0.12);
    ctx.strokeStyle = C.tealDim;
    ctx.lineWidth = lw * 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * CORE_R * 0.78;
      const y = Math.sin(a) * CORE_R * 0.78;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.rotate(-t * 0.2);
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = C.amberDim;
    ctx.beginPath();
    ctx.arc(0, 0, CORE_R * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Reactor.
    const pulse = 0.75 + 0.25 * Math.sin(t * 1.8);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, CORE_R * 0.5);
    rg.addColorStop(0, C.amberGlow + `${0.85 * pulse})`);
    rg.addColorStop(0.5, C.amberGlow + `${0.25 * pulse})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, CORE_R * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (const bay of bays) this.drawBay(bay, t);
  }

  private drawBay(bay: Bay, t: number): void {
    const { ctx, camera } = this;
    const lw = 1 / camera.zoom;
    const pad = PAD[bay.size];
    const busy = bay.occupant !== null;
    const ship = busy ? this.world.ships.find((s) => s.id === bay.occupant) : undefined;
    const reserved = busy && ship?.state === 'docking';
    const status = busy ? C.amber : C.teal;

    ctx.save();
    ctx.translate(bay.pos.x, bay.pos.y);
    ctx.rotate(bay.angle);

    // Pad plate.
    ctx.fillStyle = C.hullMid;
    ctx.strokeStyle = C.hullLight;
    ctx.lineWidth = lw * 1.4;
    ctx.beginPath();
    ctx.rect(-pad.len * 0.5 - 4, -pad.wid / 2 - 4, pad.len + 12, pad.wid + 8);
    ctx.fill();
    ctx.stroke();

    // Docking clamps either side.
    ctx.fillStyle = C.hull;
    for (const side of [-1, 1]) {
      ctx.fillRect(-pad.len * 0.5 - 2, side * (pad.wid / 2 + 2) - 3, pad.len + 6, 6);
      ctx.fillStyle = busy ? C.amber : C.tealDim;
      ctx.fillRect(pad.len * 0.5 - 2, side * (pad.wid / 2 + 2) - 2, 5, 4);
      ctx.fillStyle = C.hull;
    }

    // Centre-line guidance stripes.
    ctx.strokeStyle = C.amberGlow + '0.35)';
    ctx.lineWidth = lw * 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(-pad.len * 0.45, 0);
    ctx.lineTo(pad.len * 0.5, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Status lamp.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const blink = reserved ? 0.5 + 0.5 * Math.sin(t * 8) : 1;
    const lg = ctx.createRadialGradient(0, 0, 0, 0, 0, 12);
    const base = busy ? C.amberGlow : C.tealGlow;
    lg.addColorStop(0, base + `${0.7 * blink})`);
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(-pad.len * 0.5 - 8, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = status;
    ctx.beginPath();
    ctx.arc(-pad.len * 0.5 - 8, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Approach beacons chasing toward the station while the bay is in use.
    const span = APPROACH_R - (BAY_R + pad.len * 0.5 + 12);
    for (let i = 0; i < 5; i++) {
      const x = pad.len * 0.5 + 16 + (i / 4) * span;
      const phase = (4 - ((Math.floor(t * 4) + i) % 5)) / 4;
      const lit = busy ? 0.2 + 0.8 * (phase === 0 ? 1 : 0.15) : 0.18;
      ctx.fillStyle = C.amberGlow + `${lit})`;
      ctx.fillRect(x - 1.8, -1.8, 3.6, 3.6);
    }
    ctx.restore();
  }

  // --- Ships ------------------------------------------------------------

  private updateTrails(alpha: number): void {
    const live = new Set<number>();
    for (const ship of this.world.ships) {
      live.add(ship.id);
      let trail = this.trails.get(ship.id);
      if (!trail) {
        trail = [];
        this.trails.set(ship.id, trail);
      }
      if (ship.thrust < 0.15 || ship.state === 'servicing') {
        if (trail.length) trail.shift();
        continue;
      }
      const p = this.pose(ship, alpha);
      // Emit from the stern.
      const sx = p.x - Math.cos(p.h) * ship.cls.length * 0.5;
      const sy = p.y - Math.sin(p.h) * ship.cls.length * 0.5;
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(sx - last.x, sy - last.y) > TRAIL_SPACING) {
        trail.push({ x: sx, y: sy });
        if (trail.length > TRAIL_LEN) trail.shift();
      }
    }
    for (const id of this.trails.keys()) if (!live.has(id)) this.trails.delete(id);
  }

  private drawTrails(): void {
    const { ctx, camera } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const ship of this.world.ships) {
      const trail = this.trails.get(ship.id);
      if (!trail || trail.length < 2) continue;
      for (let i = 1; i < trail.length; i++) {
        const a = i / trail.length;
        ctx.strokeStyle = C.tealGlow + `${0.5 * a * a})`;
        ctx.lineWidth = Math.max(1 / camera.zoom, ship.cls.width * 0.22 * a);
        ctx.beginPath();
        ctx.moveTo(trail[i - 1]!.x, trail[i - 1]!.y);
        ctx.lineTo(trail[i]!.x, trail[i]!.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private hullPath(ship: Ship): void {
    const { ctx } = this;
    const L = ship.cls.length;
    const W = ship.cls.width;
    ctx.beginPath();
    switch (ship.cls.size) {
      case 'small':
        ctx.moveTo(L / 2, 0);
        ctx.lineTo(-L * 0.1, W / 2);
        ctx.lineTo(-L / 2, W * 0.42);
        ctx.lineTo(-L * 0.36, 0);
        ctx.lineTo(-L / 2, -W * 0.42);
        ctx.lineTo(-L * 0.1, -W / 2);
        break;
      case 'medium':
        ctx.moveTo(L / 2, 0);
        ctx.lineTo(L * 0.34, W * 0.3);
        ctx.lineTo(L * 0.12, W / 2);
        ctx.lineTo(-L / 2, W / 2);
        ctx.lineTo(-L / 2, -W / 2);
        ctx.lineTo(L * 0.12, -W / 2);
        ctx.lineTo(L * 0.34, -W * 0.3);
        break;
      case 'large':
        ctx.moveTo(L / 2, 0);
        ctx.lineTo(L * 0.4, W * 0.2);
        ctx.lineTo(L * 0.3, W * 0.2);
        ctx.lineTo(L * 0.22, W / 2);
        ctx.lineTo(-L * 0.46, W / 2);
        ctx.lineTo(-L / 2, W * 0.36);
        ctx.lineTo(-L / 2, -W * 0.36);
        ctx.lineTo(-L * 0.46, -W / 2);
        ctx.lineTo(L * 0.22, -W / 2);
        ctx.lineTo(L * 0.3, -W * 0.2);
        ctx.lineTo(L * 0.4, -W * 0.2);
        break;
    }
    ctx.closePath();
  }

  private drawShip(ship: Ship, p: Pose, t: number): void {
    const { ctx, camera } = this;
    const L = ship.cls.length;
    const W = ship.cls.width;
    const lw = 1.5 / camera.zoom;
    const accent = ship.role === 'deliver' ? C.amber : C.teal;
    const accentGlow = ship.role === 'deliver' ? C.amberGlow : C.tealGlow;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.h);

    // Engine glow (additive, drawn first so the hull sits on top).
    if (ship.thrust > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flicker = 0.85 + 0.15 * Math.sin(t * 40 + ship.id * 3);
      const engines = ship.cls.size === 'small' ? [0] : [-W * 0.28, W * 0.28];
      for (const ey of engines) {
        const r = W * (ship.cls.size === 'large' ? 0.5 : 0.6) * ship.thrust * flicker;
        const g = ctx.createRadialGradient(-L / 2, ey, 0, -L / 2, ey, r * 2);
        g.addColorStop(0, C.tealGlow + '0.95)');
        g.addColorStop(0.35, C.tealGlow + '0.35)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(-L / 2, ey, r * 2, 0, Math.PI * 2);
        ctx.fill();
        // Exhaust plume.
        ctx.fillStyle = C.tealGlow + `${0.5 * ship.thrust})`;
        ctx.beginPath();
        ctx.moveTo(-L / 2 + 1, ey - r * 0.35);
        ctx.lineTo(-L / 2 - r * 3.2 * flicker, ey);
        ctx.lineTo(-L / 2 + 1, ey + r * 0.35);
        ctx.fill();
      }
      ctx.restore();
    }

    // Hull.
    this.hullPath(ship);
    const hg = ctx.createLinearGradient(0, -W / 2, 0, W / 2);
    hg.addColorStop(0, C.hullLight);
    hg.addColorStop(0.5, C.hullMid);
    hg.addColorStop(1, C.hull);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Spine and panel lines.
    ctx.strokeStyle = C.bg;
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    ctx.moveTo(L * 0.3, 0);
    ctx.lineTo(-L * 0.42, 0);
    ctx.stroke();

    // Cargo pods.
    const pods = ship.cls.size === 'small' ? 0 : ship.cls.size === 'medium' ? 3 : 5;
    if (pods) {
      const podL = L * (ship.cls.size === 'medium' ? 0.15 : 0.12);
      const podW = W * 0.24;
      for (let i = 0; i < pods; i++) {
        const x = -L * 0.34 + (i / (pods - 1)) * L * (ship.cls.size === 'medium' ? 0.4 : 0.52);
        for (const side of [-1, 1]) {
          const filled = ship.load > (i + 0.5) / pods - 0.001;
          ctx.fillStyle = filled ? GOODS[ship.good].color : '#0c1015';
          ctx.globalAlpha = filled ? 0.85 : 1;
          ctx.fillRect(x - podL / 2, side * W * 0.3 - podW / 2, podL, podW);
        }
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = ship.load > 0.3 ? GOODS[ship.good].color : '#0c1015';
      ctx.fillRect(-L * 0.32, -W * 0.14, L * 0.22, W * 0.28);
    }

    // Cockpit and nav lights.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = accentGlow + '0.9)';
    ctx.beginPath();
    ctx.arc(L * 0.28, 0, Math.max(1.4, W * 0.09), 0, Math.PI * 2);
    ctx.fill();
    const strobe = Math.sin(t * 4 + ship.id * 1.7) > 0.85;
    if (strobe) {
      ctx.fillStyle = C.amberGlow + '0.9)';
      ctx.beginPath();
      ctx.arc(-L * 0.42, W * 0.42, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawSelection(alpha: number, t: number): void {
    if (this.selectedId === null) return;
    const ship = this.world.ships.find((s) => s.id === this.selectedId);
    if (!ship) return;
    const { ctx, camera } = this;
    const p = this.pose(ship, alpha);
    const r = Math.max(ship.cls.length * 0.85, 18 / camera.zoom);
    const lw = 1.5 / camera.zoom;

    ctx.save();
    ctx.strokeStyle = C.teal;
    ctx.lineWidth = lw;
    ctx.setLineDash([6 * lw * 2, 5 * lw * 2]);
    ctx.lineDashOffset = -t * 20 * lw;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // Line to the next waypoint / assigned bay.
    const bay = this.world.bayFor(ship);
    const target = bay && ship.state === 'docking' ? bay.pos : ship.route[0];
    if (target) {
      ctx.setLineDash([3 * lw * 2, 6 * lw * 2]);
      ctx.strokeStyle = C.tealGlow + '0.5)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Text labels, shown once zoomed in enough to read. */
  private drawLabels(): void {
    const { ctx, camera } = this;
    if (camera.zoom < 0.45) return;
    const size = 11 / camera.zoom;
    ctx.save();
    ctx.font = `${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const bay of this.world.bays) {
      const r = BAY_R + PAD[bay.size].len * 0.5 + 24;
      ctx.fillStyle = bay.occupant === null ? C.tealGlow + '0.8)' : C.amberGlow + '0.9)';
      ctx.fillText(bay.id, Math.cos(bay.angle) * (r + 14), Math.sin(bay.angle) * (r + 14));
    }
    if (camera.zoom > 0.9) {
      ctx.fillStyle = C.amberGlow + '0.7)';
      ctx.fillText('QUEUE', Math.cos(LANE_ANGLES[0]!) * (HOLD_R - 30), Math.sin(LANE_ANGLES[0]!) * (HOLD_R - 30));
    }
    ctx.restore();
  }
}

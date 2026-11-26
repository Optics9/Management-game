import { DAY_SECONDS, GOODS, GOOD_IDS } from '../sim/config';
import type { World } from '../sim/world';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const fmt = (n: number): string => Math.round(n).toLocaleString('en-GB');

const STATE_LABEL: Record<string, string> = {
  queued: 'Holding for a bay',
  docking: 'Approaching bay',
  servicing: 'Docked, trading',
  undocking: 'Backing out',
  outbound: 'Departing',
};

export class Hud {
  private credits = $('credits');
  private clock = $('clock');
  private stock = $('stock');
  private bays = $('bays');
  private traffic = $('traffic');
  private logList = $('log-list');
  private shipPanel = $('ship');
  private speedButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#speeds button'));
  private lastUpdate = 0;
  private lastLogLen = -1;
  private lastLogTime = -1;

  constructor(
    private world: World,
    onSpeed: (speed: number) => void,
  ) {
    for (const btn of this.speedButtons) {
      btn.addEventListener('click', () => onSpeed(Number(btn.dataset.speed)));
    }
  }

  setSpeed(speed: number): void {
    for (const btn of this.speedButtons) {
      btn.classList.toggle('active', Number(btn.dataset.speed) === speed);
    }
  }

  update(now: number, selectedId: number | null, force = false): void {
    if (!force && now - this.lastUpdate < 100) return;
    this.lastUpdate = now;
    const w = this.world;

    this.credits.textContent = `${fmt(w.credits)} cr`;
    const day = Math.floor(w.time / DAY_SECONDS) + 1;
    const hours = ((w.time % DAY_SECONDS) / DAY_SECONDS) * 24;
    const hh = String(Math.floor(hours)).padStart(2, '0');
    const mm = String(Math.floor((hours % 1) * 60)).padStart(2, '0');
    this.clock.textContent = `Day ${day} ${hh}:${mm}`;

    this.stock.innerHTML = GOOD_IDS.map((id) => {
      const g = GOODS[id];
      const amount = w.stock[id];
      const pct = Math.min(100, (amount / (g.target * 2)) * 100);
      return `<div class="row">
        <div class="row-head"><span>${g.name}</span><span class="mono">${fmt(amount)}</span></div>
        <div class="bar"><i style="width:${pct}%;background:${g.color}"></i><b style="left:50%"></b></div>
        <div class="row-sub mono">buy ${w.buyPrice(id).toFixed(0)} &middot; sell ${w.sellPrice(id).toFixed(0)} cr</div>
      </div>`;
    }).join('');

    this.bays.innerHTML = w.bays
      .map((b) => {
        const ship = b.occupant !== null ? w.ships.find((s) => s.id === b.occupant) : undefined;
        const cls = ship ? (ship.state === 'docking' ? 'reserved' : 'busy') : 'free';
        const text = ship ? ship.name : 'free';
        return `<div class="bay ${cls}"><span class="dot"></span><span class="mono">${b.id}</span><span class="size">${b.size}</span><span class="who">${text}</span></div>`;
      })
      .join('');

    const queued = w.ships.filter((s) => s.state === 'queued').length;
    this.traffic.innerHTML = `
      <div class="kv"><span>In queue</span><span class="mono">${queued}</span></div>
      <div class="kv"><span>Ships in sector</span><span class="mono">${w.ships.length}</span></div>
      <div class="kv"><span>Visits served</span><span class="mono">${w.stats.visits}</span></div>
      <div class="kv"><span>Dock fees</span><span class="mono">${fmt(w.stats.fees)} cr</span></div>`;

    const last = w.log[w.log.length - 1];
    if (w.log.length !== this.lastLogLen || last?.time !== this.lastLogTime) {
      this.lastLogLen = w.log.length;
      this.lastLogTime = last?.time ?? -1;
      this.logList.innerHTML = w.log
        .slice(-9)
        .reverse()
        .map((e) => {
          const h = ((e.time % DAY_SECONDS) / DAY_SECONDS) * 24;
          const stamp = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
          return `<li class="${e.kind}"><span class="mono">${stamp}</span> ${e.text}</li>`;
        })
        .join('');
    }

    this.renderShipPanel(selectedId);
  }

  private renderShipPanel(selectedId: number | null): void {
    const ship = selectedId === null ? undefined : this.world.ships.find((s) => s.id === selectedId);
    if (!ship) {
      this.shipPanel.classList.add('hidden');
      return;
    }
    this.shipPanel.classList.remove('hidden');
    const speed = Math.hypot(ship.vx, ship.vy);
    const good = GOODS[ship.good];
    this.shipPanel.innerHTML = `
      <h3>${ship.name}</h3>
      <div class="kv"><span>Class</span><span>${ship.cls.name}</span></div>
      <div class="kv"><span>Status</span><span>${STATE_LABEL[ship.state] ?? ship.state}</span></div>
      <div class="kv"><span>Bay</span><span class="mono">${ship.bayId ?? '-'}</span></div>
      <div class="kv"><span>Business</span><span>${ship.role === 'deliver' ? 'Selling' : 'Buying'} ${ship.quantity} ${good.name}</span></div>
      <div class="kv"><span>Hold</span><span class="mono">${Math.round(ship.load * 100)}%</span></div>
      <div class="kv"><span>Speed</span><span class="mono">${speed.toFixed(0)} / ${ship.cls.maxSpeed}</span></div>`;
  }
}

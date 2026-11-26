import './style.css';
import { DT } from './sim/config';
import { World } from './sim/world';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';

const SPEEDS = [0, 1, 2, 5, 10];
const MAX_STEPS_PER_FRAME = 40;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);

const canvas = document.getElementById('view') as HTMLCanvasElement;
const world = new World(seed);
const camera = new Camera();
const renderer = new Renderer(canvas, world, camera);

let speed = 1;
let alpha = 1;
let accumulator = 0;

const hud = new Hud(world, (s) => setSpeed(s));
function setSpeed(s: number): void {
  speed = s;
  hud.setSpeed(s);
}
setSpeed(1);

function fitCamera(): void {
  renderer.resize();
  // Fit the outpost and the first holding slots on screen.
  const span = 1250;
  camera.zoom = Math.min(1, Math.max(0.2, Math.min(renderer.width, renderer.height) / span));
}
fitCamera();
window.addEventListener('resize', () => renderer.resize());

// --- Input ---------------------------------------------------------------

let dragging = false;
let moved = 0;
let lastX = 0;
let lastY = 0;
const pointers = new Map<number, { x: number; y: number }>();
let pinchDist = 0;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 1) {
    dragging = true;
    moved = 0;
    lastX = e.offsetX;
    lastY = e.offsetY;
    canvas.classList.add('dragging');
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    if (pinchDist > 0) {
      camera.zoomAt((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, d / pinchDist, renderer.width, renderer.height);
    }
    pinchDist = d;
    moved = 99;
    return;
  }
  if (!dragging) return;
  const dx = e.offsetX - lastX;
  const dy = e.offsetY - lastY;
  moved += Math.abs(dx) + Math.abs(dy);
  camera.panBy(dx, dy);
  lastX = e.offsetX;
  lastY = e.offsetY;
});

const endPointer = (e: PointerEvent): void => {
  const wasClick = dragging && moved < 5 && pointers.size === 1;
  pointers.delete(e.pointerId);
  if (pointers.size === 0) {
    dragging = false;
    canvas.classList.remove('dragging');
  }
  pinchDist = 0;
  if (wasClick && e.type === 'pointerup') {
    const ship = renderer.pickShip(e.offsetX, e.offsetY, alpha);
    renderer.selectedId = ship ? ship.id : null;
    hud.update(performance.now(), renderer.selectedId, true);
  }
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camera.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015), renderer.width, renderer.height);
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    setSpeed(speed === 0 ? 1 : 0);
  } else if (e.key >= '1' && e.key <= '4') {
    setSpeed(SPEEDS[Number(e.key)]!);
  } else if (e.key === 'Escape') {
    renderer.selectedId = null;
  }
});

// --- Main loop -------------------------------------------------------------

let last = performance.now();
function frame(now: number): void {
  const realDt = Math.min(0.25, (now - last) / 1000);
  last = now;

  if (speed > 0) {
    accumulator += realDt * speed;
    let steps = 0;
    while (accumulator >= DT && steps < MAX_STEPS_PER_FRAME) {
      world.step();
      accumulator -= DT;
      steps++;
    }
    if (steps >= MAX_STEPS_PER_FRAME) accumulator = 0;
    alpha = accumulator / DT;
  }

  renderer.render(alpha, now);
  hud.update(now, renderer.selectedId);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handy for debugging and automated checks.
(window as unknown as Record<string, unknown>).__game = { world, camera, renderer, setSpeed };

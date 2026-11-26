export class Camera {
  x = 0;
  y = 0;
  zoom = 0.6;
  readonly minZoom = 0.12;
  readonly maxZoom = 4;

  /** Convert a screen-space point (CSS pixels) to world space. */
  screenToWorld(sx: number, sy: number, width: number, height: number): { x: number; y: number } {
    return {
      x: (sx - width / 2) / this.zoom + this.x,
      y: (sy - height / 2) / this.zoom + this.y,
    };
  }

  /** Zoom while keeping the world point under the cursor fixed. */
  zoomAt(sx: number, sy: number, factor: number, width: number, height: number): void {
    const before = this.screenToWorld(sx, sy, width, height);
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor));
    const after = this.screenToWorld(sx, sy, width, height);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }

  panBy(dxScreen: number, dyScreen: number): void {
    this.x -= dxScreen / this.zoom;
    this.y -= dyScreen / this.zoom;
  }
}

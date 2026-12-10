// What's under a point of the 3D view: the wall or door the point lands on, or the cell of floor
// (or ceiling) it shows. A ray from the eye through the point steps cell by cell across the grid to
// the first edge that isn't open; the point's height on screen then says whether it hit that edge
// or the floor or ceiling in front of it.
import type { Cam } from "./camera";
import { type Dir, type Level, edgeKind } from "./map";
import type { Viewport } from "./project";

export type Pick =
  | { what: "wall" | "door"; x: number; y: number; dir: Dir }
  | { what: "cell"; x: number; y: number };

/** The thing at (sx, sy) in viewport pixels, seen from `cam`, or null if the ray finds nothing. */
export function pickAt(level: Level, cam: Cam, vp: Viewport, sx: number, sy: number): Pick | null {
  const fx = Math.sin(cam.yaw);
  const fy = -Math.cos(cam.yaw);
  // Across the screen: right is (-fy, fx). The ray's step along it per unit of depth.
  const r = (sx - vp.w / 2) / vp.f;
  const dx = fx - fy * r;
  const dy = fy + fx * r;
  // Height up the wall at depth z: the eye is at vp.eye, walls are 1 high.
  const heightAt = (z: number) => vp.eye - ((sy - vp.h / 2) / vp.f) * z;
  const cellAt = (z: number): Pick | null => {
    const x = Math.floor(cam.x + dx * z);
    const y = Math.floor(cam.y + dy * z);
    return x >= 0 && y >= 0 && x < level.width && y < level.height ? { what: "cell", x, y } : null;
  };
  let cx = Math.floor(cam.x);
  let cy = Math.floor(cam.y);
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  let tx = dx > 0 ? (cx + 1 - cam.x) / dx : dx < 0 ? (cam.x - cx) / -dx : Infinity;
  let ty = dy > 0 ? (cy + 1 - cam.y) / dy : dy < 0 ? (cam.y - cy) / -dy : Infinity;
  const ddx = Math.abs(1 / dx);
  const ddy = Math.abs(1 / dy);
  for (let i = 0; i < 128; i++) {
    const alongX = tx < ty;
    const t = alongX ? tx : ty;
    const dir: Dir = alongX ? (stepX > 0 ? "east" : "west") : stepY > 0 ? "south" : "north";
    const kind = edgeKind(level, cx, cy, dir);
    if (kind !== "open") {
      const v = heightAt(t);
      if (v >= 0 && v <= 1) return { what: kind, x: cx, y: cy, dir };
      // Below the wall's foot or above its top: the floor or ceiling between here and it.
      const z = v < 0 ? vp.eye / (vp.eye - v) * t : (1 - vp.eye) / (v - vp.eye) * t;
      return cellAt(Math.min(z, t - 1e-6));
    }
    if (alongX) {
      cx += stepX;
      tx += ddx;
    } else {
      cy += stepY;
      ty += ddy;
    }
  }
  return null;
}

// Camera-space transform, near-plane clipping and perspective projection for the SVG renderer.
import type { Cam } from "./camera";

export interface Viewport {
  w: number;
  h: number;
  /** Focal length in pixels. */
  f: number;
  /** Eye height, in wall heights (walls are 1 tall). */
  eye: number;
}

export const NEAR = 0.04;

export function viewport(w: number, h: number, fovDeg: number): Viewport {
  return { w, h, f: w / 2 / Math.tan((fovDeg * Math.PI) / 360), eye: 0.5 };
}

/** A point in camera space: x right, v up, z forward. */
export type P3 = [number, number, number];

export function toCamera(cam: Cam, X: number, Y: number, V: number): P3 {
  const fx = Math.sin(cam.yaw);
  const fy = -Math.cos(cam.yaw);
  const dx = X - cam.x;
  const dy = Y - cam.y;
  return [dx * -fy + dy * fx, V, dx * fx + dy * fy];
}

/** Clip a convex polygon to z >= NEAR (Sutherland–Hodgman against one plane). */
export function clipNear(poly: P3[]): P3[] {
  const out: P3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const ain = a[2] >= NEAR;
    const bin = b[2] >= NEAR;
    if (ain) out.push(a);
    if (ain !== bin) {
      const t = (NEAR - a[2]) / (b[2] - a[2]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
    }
  }
  return out;
}

export function projectPath(vp: Viewport, poly: P3[]): string {
  let d = "";
  for (let i = 0; i < poly.length; i++) {
    const [x, v, z] = poly[i]!;
    const sx = vp.w / 2 + (x / z) * vp.f;
    const sy = vp.h / 2 - ((v - vp.eye) / z) * vp.f;
    d += (i ? "L" : "M") + sx.toFixed(1) + " " + sy.toFixed(1);
  }
  return d + "Z";
}

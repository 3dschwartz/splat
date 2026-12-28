import * as pc from 'playcanvas';
import { Collider } from './collision.js';

const MIN = 4; // so viele Splat-Mittelpunkte machen einen Voxel fest
const key = (x, y, z) => (x + 32768) * 4294967296 + (y + 32768) * 65536 + (z + 32768);

// Belegungsraster aus den Splat-Mittelpunkten
export class VoxelCollider {
  constructor(centers, matrix, size) {
    this.size = size;
    const count = new Map(), v = new pc.Vec3();
    this.solid = new Set();
    for (let i = 0; i < centers.length; i += 3) {
      matrix.transformPoint(v.set(centers[i], centers[i + 1], centers[i + 2]), v);
      const x = this.cell(v.x), y = this.cell(v.y), z = this.cell(v.z);
      if (!(Math.abs(x) < 32768 && Math.abs(y) < 32768 && Math.abs(z) < 32768)) continue;
      const k = key(x, y, z), n = (count.get(k) ?? 0) + 1;
      count.set(k, n);
      if (n === MIN) this.solid.add(k);
    }
  }

  move(pos, delta, r) { return Collider.prototype.move.call(this, pos, delta, r); }
  cell(c) { return Math.floor(c / this.size); }
  has(x, y, z) { return this.solid.has(key(x, y, z)); }

  resolve(pos, r) {
    const s = this.size;
    // steckt die Kamera schon in einem Voxel, frei lassen statt festklemmen
    if (this.has(this.cell(pos.x), this.cell(pos.y), this.cell(pos.z))) return;
    const d = new pc.Vec3();
    for (let x = this.cell(pos.x - r); x <= this.cell(pos.x + r); x++)
      for (let y = this.cell(pos.y - r); y <= this.cell(pos.y + r); y++)
        for (let z = this.cell(pos.z - r); z <= this.cell(pos.z + r); z++) {
          if (!this.has(x, y, z)) continue;
          d.set(
            pos.x - pc.math.clamp(pos.x, x * s, (x + 1) * s),
            pos.y - pc.math.clamp(pos.y, y * s, (y + 1) * s),
            pos.z - pc.math.clamp(pos.z, z * s, (z + 1) * s));
          const len = d.length();
          if (len > 1e-6 && len < r) pos.add(d.mulScalar((r - len) / len));
        }
  }

  raycast(origin, dir, max) {
    const step = this.size * 0.4, p = new pc.Vec3();
    const start = key(this.cell(origin.x), this.cell(origin.y), this.cell(origin.z));
    for (let t = step; t <= max + step; t += step) {
      p.copy(dir).mulScalar(Math.min(t, max)).add(origin);
      const x = this.cell(p.x), y = this.cell(p.y), z = this.cell(p.z);
      if (!this.has(x, y, z) || key(x, y, z) === start) continue;
      const floor = dir.y < 0 && !this.has(x, y + 1, z);
      if (floor) p.y = (y + 1) * this.size;
      return { point: p, floor };
    }
    return null;
  }
}

// Netz und Voxel gemeinsam, je nach aktivem Schalter
export function combine(list) {
  if (list.length < 2) return list[0] ?? null;
  return {
    move: Collider.prototype.move,
    resolve: (pos, r) => list.forEach(c => c.resolve(pos, r)),
    raycast(origin, dir, max) {
      const hits = list.map(c => c.raycast(origin, dir, max)).filter(Boolean);
      return hits.sort((a, b) => a.point.distance(origin) - b.point.distance(origin))[0] ?? null;
    }
  };
}

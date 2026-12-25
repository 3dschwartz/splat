import * as pc from 'playcanvas';

// Kugel gegen Dreiecke, beschleunigt durch ein gleichmäßiges Raster
export class Collider {
  constructor(local, matrix) {
    const p = new Float32Array(local.length), v = new pc.Vec3();
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < local.length; i += 3) {
      matrix.transformPoint(v.set(local[i], local[i + 1], local[i + 2]), v);
      [v.x, v.y, v.z].forEach((c, a) => {
        p[i + a] = c;
        if (c < min[a]) min[a] = c;
        if (c > max[a]) max[a] = c;
      });
    }
    this.p = p;
    this.size = Math.max(...max.map((m, a) => m - min[a])) / 64 || 1;
    this.cells = new Map();
    this.large = []; // sehr große Dreiecke werden immer geprüft
    for (let t = 0; t < p.length; t += 9) {
      const lo = [0, 1, 2].map(a => this.cell(Math.min(p[t + a], p[t + 3 + a], p[t + 6 + a])));
      const hi = [0, 1, 2].map(a => this.cell(Math.max(p[t + a], p[t + 3 + a], p[t + 6 + a])));
      if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 64) { this.large.push(t); continue; }
      this.visit(lo, hi, key => {
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(t);
      });
    }
  }

  cell(c) { return Math.floor(c / this.size); }

  visit(lo, hi, fn) {
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) fn(`${x},${y},${z}`);
  }

  // Bewegt pos um delta in kleinen Schritten und schiebt aus Wänden heraus (Gleiten)
  move(pos, delta, r) {
    const steps = Math.min(64, Math.max(1, Math.ceil(delta.length() / (r * 0.5))));
    const step = delta.clone().mulScalar(1 / steps);
    for (let i = 0; i < steps; i++) {
      pos.add(step);
      this.resolve(pos, r);
    }
    return pos;
  }

  resolve(pos, r) {
    const near = new Set(this.large);
    const lo = [pos.x, pos.y, pos.z].map(c => this.cell(c - r));
    const hi = [pos.x, pos.y, pos.z].map(c => this.cell(c + r));
    this.visit(lo, hi, key => this.cells.get(key)?.forEach(t => near.add(t)));
    const tri = new pc.Vec3(), a = new pc.Vec3(), b = new pc.Vec3(), c = new pc.Vec3();
    for (const t of near) {
      a.set(this.p[t], this.p[t + 1], this.p[t + 2]);
      b.set(this.p[t + 3], this.p[t + 4], this.p[t + 5]);
      c.set(this.p[t + 6], this.p[t + 7], this.p[t + 8]);
      closest(pos, a, b, c, tri);
      const d = tri.sub2(pos, tri);
      const len = d.length();
      if (len > 1e-6 && len < r) pos.add(d.mulScalar((r - len) / len));
    }
  }
}

// Nächster Punkt auf dem Dreieck (Ericson, Real-Time Collision Detection)
function closest(p, a, b, c, out) {
  const ab = new pc.Vec3().sub2(b, a), ac = new pc.Vec3().sub2(c, a), v = new pc.Vec3();
  const d1 = ab.dot(v.sub2(p, a)), d2 = ac.dot(v);
  if (d1 <= 0 && d2 <= 0) return out.copy(a);
  const d3 = ab.dot(v.sub2(p, b)), d4 = ac.dot(v);
  if (d3 >= 0 && d4 <= d3) return out.copy(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return out.copy(ab).mulScalar(d1 / (d1 - d3)).add(a);
  const d5 = ab.dot(v.sub2(p, c)), d6 = ac.dot(v);
  if (d6 >= 0 && d5 <= d6) return out.copy(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return out.copy(ac).mulScalar(d2 / (d2 - d6)).add(a);
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 >= d3 && d5 >= d6) {
    return out.sub2(c, b).mulScalar((d4 - d3) / (d4 - d3 + d5 - d6)).add(b);
  }
  const n = 1 / (va + vb + vc);
  return out.copy(a).add(ab.mulScalar(vb * n)).add(ac.mulScalar(vc * n));
}

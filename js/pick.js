import * as pc from 'playcanvas';

// Weltpunkt unter (x, y) in CSS-Pixeln: Splat-Mittelpunkte nahe am Sichtstrahl suchen
export function pickPoint(camera, canvas, splat, x, y) {
  const centers = splat?.centers();
  if (!centers) return null;
  const cam = camera.camera;
  const m = new pc.Mat4().mul2(cam.projectionMatrix, cam.viewMatrix).mul(splat.entity.getWorldTransform()).data;
  const w2 = canvas.clientWidth / 2, h2 = canvas.clientHeight / 2;
  const near = [], wide = [];
  for (let i = 0; i < centers.length; i += 3) {
    const a = centers[i], b = centers[i + 1], c = centers[i + 2];
    const w = m[3] * a + m[7] * b + m[11] * c + m[15];
    if (!(w > cam.nearClip)) continue;
    const dx = ((m[0] * a + m[4] * b + m[8] * c + m[12]) / w + 1) * w2 - x;
    const dy = (1 - (m[1] * a + m[5] * b + m[9] * c + m[13]) / w) * h2 - y;
    const d = dx * dx + dy * dy;
    if (d < 36) near.push(w);
    else if (d < 900) wide.push(w);
  }
  const depths = near.length >= 5 ? near : near.concat(wide);
  if (!depths.length) return null;
  // vorderes Zehntel statt Minimum: einzelne Floater werden übersprungen
  depths.sort((p, q) => p - q);
  const depth = depths[Math.floor(depths.length * 0.1)];
  const origin = camera.getPosition();
  const dir = cam.screenToWorld(x, y, 1).sub(origin).normalize();
  return dir.mulScalar(depth / dir.dot(camera.forward)).add(origin);
}

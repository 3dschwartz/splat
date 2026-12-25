import * as pc from 'playcanvas';

export class FlyControls {
  constructor(canvas, camera) {
    this.camera = camera;
    this.keys = new Set();
    this.pointers = new Map();
    this.pending = new pc.Vec3(); // Verschiebung im Kameraraum
    this.speed = 0.5; // Szeneneinheiten pro Sekunde
    this.orbit = false;
    this.orbitDist = 2;
    this.center = new pc.Vec3();
    this.home = { pos: new pc.Vec3(0, 0, 0), yaw: 0, pitch: 0 };
    this.reset();

    addEventListener('keydown', e => { if (e.target.type !== 'number' && !e.ctrlKey && !e.metaKey) this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    for (const type of ['pointerup', 'pointercancel']) {
      canvas.addEventListener(type, e => this.pointers.delete(e.pointerId));
    }
    canvas.addEventListener('pointermove', e => this.drag(e));
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      // eine Raststufe (ca. 100 px) = 1/10 Sekunde Flug; Touchpads anteilig
      const notch = pc.math.clamp(e.deltaY * (e.deltaMode ? 33 : 1) / 100, -1, 1);
      this.pending.z += notch * this.speed * 0.1 * this.factor();
    }, { passive: false });
  }

  drag(e) {
    const last = this.pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
    const pan = this.speed * 0.003;
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      this.pending.z -= (after - before) * this.speed * 0.005;
      this.pending.x -= dx * pan / 2;
      this.pending.y += dy * pan / 2;
    } else if (e.buttons & 6) {
      this.pending.x -= dx * pan;
      this.pending.y += dy * pan;
    } else {
      this.yaw -= dx * 0.2;
      this.pitch = pc.math.clamp(this.pitch - dy * 0.2, -89, 89);
    }
    last.x = e.clientX;
    last.y = e.clientY;
  }

  factor() {
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) return 3;
    return this.keys.has('KeyC') ? 0.25 : 1;
  }

  // Start bleibt am Ursprung; die Box-Mitte dient nur als Orbit-Abstand
  frame({ entity, aabb: local }) {
    const box = new pc.BoundingBox();
    box.setFromTransformedAabb(local, entity.getWorldTransform());
    this.center.copy(box.center);
    this.reset();
  }

  setOrbit(on) {
    this.orbit = on;
    const d = new pc.Vec3().sub2(this.center, this.camera.getPosition()).dot(this.camera.forward);
    this.orbitDist = d > 0.5 ? d : 2;
  }

  reset() {
    this.yaw = this.home.yaw;
    this.pitch = this.home.pitch;
    this.camera.setPosition(this.home.pos);
    this.camera.setEulerAngles(this.pitch, this.yaw, 0);
    this.pending.set(0, 0, 0);
  }

  update(dt, collider, radius) {
    const before = this.camera.forward.clone();
    this.camera.setEulerAngles(this.pitch, this.yaw, 0);
    const k = c => (this.keys.has(c) ? 1 : 0);
    const move = new pc.Vec3(k('KeyD') - k('KeyA'), k('KeyE') - k('KeyQ'), k('KeyS') - k('KeyW'));
    move.mulScalar(this.speed * this.factor() * dt).add(this.pending);
    this.pending.set(0, 0, 0);
    if (this.orbit) this.orbitDist = Math.max(0.1, this.orbitDist + move.z);
    this.camera.getRotation().transformVector(move, move);
    // Orbit: Position so nachführen, dass der Drehpunkt vor der Kamera bleibt
    if (this.orbit) move.add(before.sub(this.camera.forward).mulScalar(this.orbitDist));
    if (!move.lengthSq()) return;
    const pos = this.camera.getPosition().clone();
    if (collider) collider.move(pos, move, radius);
    else pos.add(move);
    this.camera.setPosition(pos);
  }
}

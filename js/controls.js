import * as pc from 'playcanvas';

export class FlyControls {
  constructor(canvas, camera) {
    this.camera = camera;
    this.keys = new Set();
    this.pointers = new Map();
    this.pending = new pc.Vec3(); // Verschiebung im Kameraraum
    this.speed = 0.5; // Szeneneinheiten pro Sekunde
    this.pivot = null; // Drehpunkt (Marker) in Weltkoordinaten
    this.flight = null; // laufende Fahrt zu einem Punkt
    this.onDoubleClick = null; // (x, y) relativ zum Canvas
    let down = null, tap = null;
    this.home = { pos: new pc.Vec3(0, 0, 0), yaw: 0, pitch: 0 };
    this.reset();

    addEventListener('keydown', e => { if (e.target.type !== 'number' && !e.ctrlKey && !e.metaKey) this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      down = this.pointers.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    });
    // eigene Erkennung, damit Doppeltippen auf iOS genauso funktioniert
    canvas.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) { tap = null; return; }
      if (tap && e.timeStamp - tap.time < 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 25) {
        tap = null;
        const r = canvas.getBoundingClientRect();
        this.onDoubleClick?.(e.clientX - r.left, e.clientY - r.top);
      } else tap = { x: e.clientX, y: e.clientY, time: e.timeStamp };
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

  // Fahrt zum Punkt: dorthin schwenken und auf ein Viertel des Abstands heranfahren
  flyTo(point, minDist) {
    const from = this.camera.getPosition().clone();
    const dir = new pc.Vec3().sub2(point, from);
    const dist = dir.length();
    if (dist < 1e-3) return;
    dir.mulScalar(1 / dist);
    const stop = Math.min(dist, Math.max(minDist, dist * 0.25));
    const yaw = Math.atan2(-dir.x, -dir.z) * pc.math.RAD_TO_DEG;
    this.flight = {
      t: 0, from, to: point.clone().sub(dir.clone().mulScalar(stop)),
      yaw: this.yaw, pitch: this.pitch,
      dYaw: ((yaw - this.yaw) % 360 + 540) % 360 - 180,
      dPitch: pc.math.clamp(Math.asin(dir.y) * pc.math.RAD_TO_DEG, -89, 89) - this.pitch,
      last: [this.yaw, this.pitch]
    };
  }

  // true, solange die Fahrt läuft; jede eigene Eingabe bricht sie ab
  fly(dt) {
    const f = this.flight;
    if (!f) return false;
    const moved = this.pending.lengthSq() > 0 || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].some(k => this.keys.has(k));
    if (moved || this.yaw !== f.last[0] || this.pitch !== f.last[1]) {
      this.flight = null;
      return false;
    }
    f.t = Math.min(1, f.t + dt / 0.9);
    const s = f.t * f.t * (3 - 2 * f.t);
    this.yaw = f.yaw + f.dYaw * s;
    this.pitch = f.pitch + f.dPitch * s;
    f.last = [this.yaw, this.pitch];
    this.camera.setPosition(new pc.Vec3().lerp(f.from, f.to, s));
    this.camera.setEulerAngles(this.pitch, this.yaw, 0);
    if (f.t === 1) this.flight = null;
    return true;
  }

  reset() {
    this.yaw = this.home.yaw;
    this.pitch = this.home.pitch;
    this.camera.setPosition(this.home.pos);
    this.camera.setEulerAngles(this.pitch, this.yaw, 0);
    this.pending.set(0, 0, 0);
    this.flight = null;
  }

  update(dt, collider, radius) {
    if (this.fly(dt)) return;
    const before = this.camera.getRotation().clone();
    this.camera.setEulerAngles(this.pitch, this.yaw, 0);
    const k = c => (this.keys.has(c) ? 1 : 0);
    const move = new pc.Vec3(k('KeyD') - k('KeyA'), k('KeyE') - k('KeyQ'), k('KeyS') - k('KeyW'));
    move.mulScalar(this.speed * this.factor() * dt).add(this.pending);
    this.pending.set(0, 0, 0);
    const zoom = this.pivot ? move.z : 0;
    if (this.pivot) move.z = 0;
    this.camera.getRotation().transformVector(move, move);
    if (this.pivot) {
      // Position mit der Blickrichtung um den Marker drehen: er bleibt an derselben Bildstelle
      const pos = this.camera.getPosition();
      const offset = new pc.Vec3().sub2(pos, this.pivot);
      before.invert().transformVector(offset, offset);
      this.camera.getRotation().transformVector(offset, offset);
      const dist = offset.length();
      // Vor/zurück läuft auf der Linie zum Marker
      if (dist > 1e-6) offset.mulScalar(Math.max(0.05, dist + zoom) / dist);
      move.add(offset.add(this.pivot).sub(pos));
    }
    if (!move.lengthSq()) return;
    const pos = this.camera.getPosition().clone();
    if (collider) collider.move(pos, move, radius);
    else pos.add(move);
    this.camera.setPosition(pos);
  }
}

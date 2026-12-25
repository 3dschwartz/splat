import * as pc from 'playcanvas';

// Kamera-Waypoints: merken, anspringen, als weiche Fahrt abspielen, als JSON sichern
export class Waypoints {
  constructor(controls, list, onPlay) {
    this.controls = controls;
    this.list = list;
    this.onPlay = onPlay; // meldet Start/Ende der Fahrt an die Oberfläche
    this.points = []; // { pos: [x, y, z], yaw, pitch }
    this.playing = false;
    this.pos = new pc.Vec3();
  }

  add() {
    const p = this.controls.camera.getPosition();
    this.points.push({ pos: [p.x, p.y, p.z], yaw: this.controls.yaw, pitch: this.controls.pitch });
    this.render();
  }

  apply(pos, yaw, pitch) {
    const c = this.controls;
    c.yaw = yaw;
    c.pitch = pitch;
    c.pending.set(0, 0, 0);
    c.flight = null;
    c.camera.setPosition(pos[0], pos[1], pos[2]);
    c.camera.setEulerAngles(pitch, yaw, 0);
    this.pos.copy(c.camera.getPosition());
  }

  go(i) {
    this.stop();
    const w = this.points[i];
    this.apply(w.pos, w.yaw, w.pitch);
  }

  render() {
    this.list.replaceChildren(...this.points.map((_, i) => {
      const li = document.createElement('li');
      const go = document.createElement('button');
      go.textContent = `Punkt ${i + 1}`;
      go.onclick = () => this.go(i);
      const del = document.createElement('button');
      del.textContent = '✕';
      del.ariaLabel = `Punkt ${i + 1} löschen`;
      del.onclick = () => { this.stop(); this.points.splice(i, 1); this.render(); };
      li.append(go, del);
      return li;
    }));
  }

  play() {
    if (this.points.length < 2) return false;
    // Winkel fortlaufend machen, damit immer der kurze Weg gedreht wird
    let yaw = this.points[0].yaw;
    this.path = this.points.map(w => {
      yaw += ((w.yaw - yaw) % 360 + 540) % 360 - 180;
      return [...w.pos, yaw, w.pitch];
    });
    // Dauer je Abschnitt: nach Strecke (Tempo-Regler) oder Drehung (60°/s), mind. 0,5 s
    this.times = this.path.slice(1).map((b, i) => {
      const a = this.path[i];
      const dist = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const turn = Math.max(Math.abs(b[3] - a[3]), Math.abs(b[4] - a[4]));
      return Math.max(0.5, dist / this.controls.speed, turn / 60);
    });
    this.segment = 0;
    this.t = 0;
    this.go(0);
    this.last = null;
    this.playing = true;
    this.onPlay(true);
    return true;
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.onPlay(false);
  }

  // true, solange die Fahrt läuft; jede eigene Eingabe bricht sie ab
  update(dt) {
    if (!this.playing) return false;
    const c = this.controls;
    const { yaw, pitch } = this.last ?? c;
    const moved = c.pending.lengthSq() > 0 || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].some(k => c.keys.has(k));
    if (moved || (this.t + this.segment > 0 && (c.yaw !== yaw || c.pitch !== pitch))) {
      this.stop();
      return false;
    }
    this.t += dt / this.times[this.segment];
    while (this.t >= 1 && this.segment < this.times.length - 1) {
      this.t = (this.t - 1) * this.times[this.segment] / this.times[this.segment + 1];
      this.segment++;
    }
    const i = this.segment, t = Math.min(this.t, 1);
    const at = n => this.path[pc.math.clamp(n, 0, this.path.length - 1)];
    const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // Catmull-Rom-Spline durch alle Punkte
    const v = b.map((_, k) => 0.5 * (2 * b[k] + (d[k] - a[k]) * t
      + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t * t
      + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t * t * t));
    this.apply(v, v[3], pc.math.clamp(v[4], -89, 89));
    this.last = { yaw: c.yaw, pitch: c.pitch };
    if (t >= 1) this.stop();
    return true;
  }

  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ waypoints: this.points }, null, 2)], { type: 'application/json' }));
    a.download = 'waypoints.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async import(file) {
    const data = JSON.parse(await file.text()).waypoints;
    const valid = w => Array.isArray(w?.pos) && w.pos.length === 3 && [...w.pos, w.yaw, w.pitch].every(Number.isFinite);
    if (!Array.isArray(data) || !data.every(valid)) throw new Error('Keine gültige Waypoint-Datei.');
    this.stop();
    this.points = data;
    this.render();
  }
}

// Drehpunkt-Marker: aus dem Menü ins Splat ziehen, dort erneut verschiebbar
export class Marker {
  constructor({ el, source, clear, canvas, camera, controls, pick, status }) {
    Object.assign(this, { el, clear, canvas, camera, controls, dragging: false });
    for (const handle of [source, el]) {
      const move = e => { el.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; };
      handle.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        handle.setPointerCapture(e.pointerId);
        this.dragging = true;
        el.hidden = false;
        el.classList.add('drag');
        move(e);
      });
      handle.addEventListener('pointermove', e => { if (this.dragging) move(e); });
      handle.addEventListener('pointercancel', () => this.end());
      handle.addEventListener('pointerup', e => {
        if (!this.dragging) return;
        if (document.elementFromPoint(e.clientX, e.clientY) === canvas) {
          const r = canvas.getBoundingClientRect();
          const point = pick(e.clientX - r.left, e.clientY - r.top);
          if (point) this.set(point);
          else status('Hier liegt kein Splat-Punkt.');
        }
        this.end();
      });
    }
    clear.onclick = () => this.set(null);
  }

  set(point) {
    this.controls.pivot = point;
    this.clear.hidden = !point;
    this.update();
  }

  end() {
    this.dragging = false;
    this.el.classList.remove('drag');
    this.update();
  }

  // jeden Frame: Marker an seine Bildposition setzen
  update() {
    if (this.dragging) return;
    const p = this.controls.pivot, cam = this.camera;
    const visible = !!p && p.clone().sub(cam.getPosition()).dot(cam.forward) > 0;
    this.el.hidden = !visible;
    if (!visible) return;
    const s = cam.camera.worldToScreen(p), r = this.canvas.getBoundingClientRect();
    this.el.style.transform = `translate(${s.x + r.left}px,${s.y + r.top}px)`;
  }
}

import * as pc from 'playcanvas';

const HEAD = 1.6; // angenommene Augenhöhe in Metern (1 Szeneneinheit = 1 m)
const RANGE = 30; // maximale Teleport-Weite
const STEP = 3; // Netzflächen zählen nur bis zu diesem Höhenunterschied als Boden
const SNAP = 30; // Drehschritt in Grad
const DEAD = 0.15; // Totzone der Knüppel
const OK = new pc.Color(0.1, 0.9, 0.4), NO = new pc.Color(0.95, 0.2, 0.2);

// VR-Start über die Adressleiste (offerSession), Teleport mit dem Trigger, Fliegen mit den Knüppeln
export function initVr({ app, camera, controls, waypoints, marker, button, status, getCollider, getRadius }) {
  if (!navigator.xr) return;
  const rig = new pc.Entity('rig');
  app.root.addChild(rig);
  camera.reparent(rig);

  const home = new pc.Vec3();
  let place = false, aim = null, target = null, rigYaw = 0, turned = false;

  const start = () => app.xr.start(camera.camera, pc.XRTYPE_VR, pc.XRSPACE_LOCALFLOOR, {
    callback: e => { if (e) status(`VR-Fehler: ${e.message}`); }
  });

  const offer = () => {
    if (!app.xr.active) start();
  };
  // Die Engine kennt nur requestSession; für die Adressleiste stattdessen offerSession verwenden
  if (navigator.xr.offerSession) {
    app.xr._onStartOptionsReady = (type, spaceType, options, callback) => {
      navigator.xr.offerSession(type, options).then(
        session => app.xr._onSessionStart(session, spaceType, callback),
        e => app.xr._onStartFailed(e, callback)
      );
    };
  }
  navigator.xr.isSessionSupported('immersive-vr').then(ok => {
    if (!ok) return;
    if (navigator.xr.offerSession) offer();
    else { button.hidden = false; button.onclick = start; }
  }).catch(e => console.warn(e));

  app.xr.on('start', () => {
    waypoints.stop();
    marker.set(null);
    controls.flight = null;
    controls.keys.clear();
    home.copy(camera.getPosition());
    place = true;
  });

  app.xr.on('end', () => {
    aim = target = null;
    // Desktop-Ansicht an der zuletzt erreichten Stelle fortsetzen
    const pos = camera.getPosition().clone();
    const f = camera.forward;
    controls.yaw = Math.atan2(-f.x, -f.z) * pc.math.RAD_TO_DEG;
    controls.pitch = 0;
    controls.pending.set(0, 0, 0);
    rig.setPosition(0, 0, 0);
    rig.setEulerAngles(0, 0, 0);
    camera.setPosition(pos);
    camera.setEulerAngles(0, controls.yaw, 0);
    // erneut in der Adressleiste anbieten, erst nachdem die Engine aufgeräumt hat
    if (navigator.xr.offerSession) setTimeout(offer, 0);
  });

  app.xr.input.on('add', source => {
    source.on('selectstart', () => { aim = source; });
    source.on('selectend', () => {
      if (aim !== source) return;
      if (target) teleport(target);
      aim = target = null;
    });
    source.on('remove', () => { if (aim === source) aim = target = null; });
  });

  // Startpunkt: Kopf an die bisherige Kameraposition, Boden aus dem Netz falls vorhanden
  function placeRig() {
    const local = camera.getLocalPosition();
    if (!local.lengthSq()) return; // noch keine Pose
    place = false;
    const head = local.y > 0.3 ? local.y : HEAD;
    const hit = getCollider()?.raycast(home, pc.Vec3.DOWN, STEP);
    rigYaw = controls.yaw;
    rig.setEulerAngles(0, rigYaw, 0);
    const offset = rig.getRotation().transformVector(local, new pc.Vec3());
    rig.setPosition(home.x - offset.x, hit?.floor ? hit.point.y : home.y - head, home.z - offset.z);
  }

  function teleport(point) {
    const head = camera.getPosition(), pos = rig.getPosition();
    rig.setPosition(pos.x + point.x - head.x, point.y, pos.z + point.z - head.z);
  }

  // Linker Knüppel: gehen · rechter Knüppel: links/rechts drehen, vor/zurück Höhe
  function sticks(dt) {
    const move = new pc.Vec3();
    let turn = 0;
    for (const source of app.xr.input.inputSources) {
      const axes = source.gamepad?.axes;
      if (!axes) continue;
      // xr-standard: Knüppel auf Achse 2/3
      const [x, y] = [axes[2] ?? axes[0], axes[3] ?? axes[1]].map(v => (Math.abs(v) > DEAD ? v : 0));
      if (source.handedness === 'left') {
        const f = camera.forward, ahead = new pc.Vec3(f.x, 0, f.z).normalize();
        move.x += -ahead.z * x - ahead.x * y;
        move.z += ahead.x * x - ahead.z * y;
      } else if (source.handedness === 'right') {
        if (Math.abs(x) > Math.abs(y)) turn = x;
        else move.y -= y;
      }
    }

    // ein Drehschritt pro Ausschlag, um den Kopf herum
    if (Math.abs(turn) < 0.3) turned = false;
    else if (!turned && Math.abs(turn) > 0.7) {
      turned = true;
      const head = camera.getPosition().clone();
      rigYaw -= Math.sign(turn) * SNAP;
      rig.setEulerAngles(0, rigYaw, 0);
      shift(head.sub(camera.getPosition()));
    }

    if (!move.lengthSq()) return;
    move.mulScalar(controls.speed * 3 * dt); // Tempo-Regler × 3 (Standard 1,5 m/s)
    const head = camera.getPosition().clone(), next = head.clone();
    const collider = getCollider();
    if (collider) collider.move(next, move, getRadius());
    else next.add(move);
    shift(next.sub(head));
  }

  function shift(delta) {
    rig.setPosition(delta.add(rig.getPosition()));
  }

  // Ziel: der nähere Treffer aus Kollisionsnetz und Ebene auf aktueller Bodenhöhe
  function updateAim() {
    const from = aim.getOrigin(), dir = aim.getDirection();
    const floorY = rig.getPosition().y;
    let hit = getCollider()?.raycast(from, dir, RANGE);
    // weit entfernte Böden (z. B. Hüllquader als STL) nicht anspringen
    if (hit?.floor && Math.abs(hit.point.y - floorY) > STEP) hit = null;
    if (dir.y < -0.02) {
      const t = (floorY - from.y) / dir.y;
      const nearer = !hit || (!hit.floor && t < hit.point.distance(from));
      if (t > 0 && t <= RANGE && nearer) hit = { point: dir.clone().mulScalar(t).add(from), floor: true };
    }
    target = hit?.floor ? hit.point : null;
    const end = hit?.point ?? dir.clone().mulScalar(3).add(from);
    const color = target ? OK : NO;
    app.drawLine(from, end, color, false);
    if (!target) return;
    const ring = i => new pc.Vec3(Math.cos(i / 24 * 2 * Math.PI) * 0.25, 0, Math.sin(i / 24 * 2 * Math.PI) * 0.25).add(target);
    for (let i = 0; i < 24; i++) app.drawLine(ring(i), ring(i + 1), color, false);
  }

  app.on('update', dt => {
    if (!app.xr.active) return;
    if (place) placeRig();
    else sticks(Math.min(dt, 0.1));
    if (aim) updateAim();
  });
}

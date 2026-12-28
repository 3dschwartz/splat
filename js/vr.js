import * as pc from 'playcanvas';

const HEAD = 1.6; // angenommene Augenhöhe in Metern (1 Szeneneinheit = 1 m)
const RANGE = 30; // maximale Teleport-Weite
const OK = new pc.Color(0.1, 0.9, 0.4), NO = new pc.Color(0.95, 0.2, 0.2);

// VR-Start über die Adressleiste (offerSession) und Teleport mit dem Trigger
export function initVr({ app, camera, controls, waypoints, marker, button, status, getCollider }) {
  if (!navigator.xr) return;
  const rig = new pc.Entity('rig');
  app.root.addChild(rig);
  camera.reparent(rig);

  const home = new pc.Vec3();
  let place = false, aim = null, target = null;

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
    const hit = getCollider()?.raycast(home, pc.Vec3.DOWN, 10);
    rig.setEulerAngles(0, controls.yaw, 0);
    const offset = rig.getRotation().transformVector(local, new pc.Vec3());
    rig.setPosition(home.x - offset.x, hit?.floor ? hit.point.y : home.y - head, home.z - offset.z);
  }

  function teleport(point) {
    const head = camera.getPosition(), pos = rig.getPosition();
    rig.setPosition(pos.x + point.x - head.x, point.y, pos.z + point.z - head.z);
  }

  // Ziel: Treffer im Kollisionsnetz, sonst Ebene auf aktueller Bodenhöhe
  function updateAim() {
    const from = aim.getOrigin(), dir = aim.getDirection();
    let hit = getCollider()?.raycast(from, dir, RANGE);
    if (!hit && dir.y < -0.02) {
      const t = (rig.getPosition().y - from.y) / dir.y;
      if (t > 0 && t <= RANGE) hit = { point: dir.clone().mulScalar(t).add(from), floor: true };
    }
    target = hit?.floor ? hit.point : null;
    const end = hit?.point ?? dir.clone().mulScalar(3).add(from);
    const color = target ? OK : NO;
    app.drawLine(from, end, color, false);
    if (!target) return;
    const ring = i => new pc.Vec3(Math.cos(i / 24 * 2 * Math.PI) * 0.25, 0, Math.sin(i / 24 * 2 * Math.PI) * 0.25).add(target);
    for (let i = 0; i < 24; i++) app.drawLine(ring(i), ring(i + 1), color, false);
  }

  app.on('update', () => {
    if (!app.xr.active) return;
    if (place) placeRig();
    if (aim) updateAim();
  });
}

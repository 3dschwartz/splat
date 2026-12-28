import * as pc from 'playcanvas';
import { loadSplat, loadStl } from './loaders.js';
import { FlyControls } from './controls.js';
import { Collider } from './collision.js';
import { VoxelCollider, combine } from './voxels.js';
import { Waypoints } from './waypoints.js';
import { Marker } from './marker.js';
import { pickPoint } from './pick.js';
import { initVr } from './vr.js';

const $ = id => document.getElementById(id);
const canvas = $('view');
// antialias aus: bringt bei Splats nichts und kostet Leistung (wie SuperSplat)
const app = new pc.Application(canvas, { graphicsDeviceOptions: { antialias: false } });
app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
addEventListener('resize', () => app.resizeCanvas());

const camera = new pc.Entity('camera');
camera.addComponent('camera', { clearColor: new pc.Color(0.82, 0.82, 0.82), nearClip: 0.01, farClip: 5000 });
// 28 mm Kleinbild: 36 mm Sensor auf der längeren Bildseite (wie Blender „Auto“)
const lens = () => {
  camera.camera.horizontalFov = canvas.clientWidth >= canvas.clientHeight;
  camera.camera.fov = 2 * Math.atan(18 / 28) * pc.math.RAD_TO_DEG;
};
lens();
addEventListener('resize', lens);
app.root.addChild(camera);

const controls = new FlyControls(canvas, camera);
let splat = null, stl = null, collider = null;
let plyRot = 180, stlRot = 180; // 3DGS/COLMAP ist Y-nach-unten

const status = text => { $('status').textContent = text; };
const waypoints = new Waypoints(controls, $('wpList'), on => { $('wpPlay').textContent = on ? 'Fahrt stoppen' : 'Fahrt abspielen'; });
const opacity = () => 1 - $('alpha').value / 100;
const radius = () => Math.max(0.01, Number($('radius').value) || 0.2);
const pick = (x, y) => pickPoint(camera, canvas, splat, x, y);
const marker = new Marker({ el: $('marker'), source: $('markerDrag'), clear: $('markerClear'), canvas, camera, controls, pick, status });
controls.onDoubleClick = (x, y) => {
  const point = pick(x, y);
  if (!point) return;
  waypoints.stop();
  controls.flyTo(point, radius() * 1.5);
};

function orient(entity, rotX) {
  // Basis: 180° um Z (SuperSplat-Konvention), rotX als Zusatzkorrektur
  const q = new pc.Quat().setFromAxisAngle(pc.Vec3.RIGHT, rotX - 180);
  entity.setRotation(q.mul(new pc.Quat().setFromEulerAngles(0, 0, 180)));
}

function rebuildCollider() {
  collider = stl ? new Collider(stl.positions, stl.entity.getWorldTransform()) : null;
}

let voxels = null;
function rebuildVoxels() {
  voxels = null;
  if (!splat || !$('voxel').checked) return;
  const size = Math.max(0.03, Number($('voxelSize').value) || 0.15);
  voxels = new VoxelCollider(splat.centers(), splat.entity.getWorldTransform(), size);
  status(`${voxels.solid.size} Kollisions-Voxel erzeugt.`);
}
const activeCollider = () => combine([$('collide').checked && collider, voxels].filter(Boolean));
$('voxel').onchange = $('voxelSize').onchange = rebuildVoxels;

async function open(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  status(`Lade ${file.name} …`);
  try {
    if (ext === 'ply' || ext === 'sog') {
      const next = await loadSplat(app, file);
      waypoints.stop();
      marker.set(null);
      splat?.destroy();
      splat = next;
      orient(splat.entity, plyRot);
      splat.entity.enabled = $('showPly').checked;
      controls.reset();
    } else if (ext === 'stl') {
      const next = await loadStl(app, file);
      stl?.destroy();
      stl = next;
      orient(stl.entity, stlRot);
      stl.entity.enabled = $('showStl').checked;
      stl.setOpacity(opacity());
      rebuildCollider();
      if (!splat) controls.reset();
    } else if (ext === 'json') {
      await waypoints.import(file);
    } else throw new Error('Nur .ply, .sog, .stl und Waypoint-.json werden unterstützt.');
    status(`${file.name} geladen.`);
    if (ext === 'ply' || ext === 'sog') rebuildVoxels();
  } catch (e) {
    console.error(e);
    status(`Fehler: ${e.message ?? e}`);
  }
}

for (const id of ['plyFile', 'stlFile', 'wpFile']) {
  $(id).onchange = e => { if (e.target.files[0]) open(e.target.files[0]); e.target.value = ''; };
}
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => {
  e.preventDefault();
  for (const f of [...e.dataTransfer.files]) await open(f);
});
$('showPly').onchange = e => { if (splat) splat.entity.enabled = e.target.checked; };
$('showStl').onchange = e => { if (stl) stl.entity.enabled = e.target.checked; };
$('rotPly').onclick = () => { marker.set(null); plyRot = (plyRot + 90) % 360; if (splat) orient(splat.entity, plyRot); rebuildVoxels(); };
$('rotStl').onclick = () => { stlRot = (stlRot + 90) % 360; if (stl) { orient(stl.entity, stlRot); rebuildCollider(); } };
$('reset').onclick = () => { waypoints.stop(); controls.reset(); };
$('alpha').oninput = e => { $('alphaValue').textContent = e.target.value; stl?.setOpacity(opacity()); };
$('wpAdd').onclick = () => waypoints.add();
$('wpPlay').onclick = () => {
  if (waypoints.playing) waypoints.stop();
  else if (!waypoints.play()) status('Für eine Fahrt mindestens 2 Punkte anlegen.');
};
$('wpExport').onclick = () => {
  if (waypoints.points.length) waypoints.export();
  else status('Noch keine Waypoints vorhanden.');
};
$('speed').oninput = e => {
  controls.speed = 0.5 * 2 ** e.target.value;
  $('speedValue').textContent = controls.speed.toFixed(2);
};

initVr({ app, camera, controls, waypoints, marker, button: $('vrStart'), status, getCollider: activeCollider, getRadius: radius });

app.on('update', dt => {
  if (app.xr?.active) return; // in VR steuert das Headset (vr.js)
  const step = Math.min(dt, 0.1);
  if (!waypoints.update(step)) controls.update(step, activeCollider(), radius());
  marker.update();
});
app.start();

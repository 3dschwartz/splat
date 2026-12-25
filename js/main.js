import * as pc from 'playcanvas';
import { loadSplat, loadStl } from './loaders.js';
import { FlyControls } from './controls.js';
import { Collider } from './collision.js';

const $ = id => document.getElementById(id);
const canvas = $('view');
// antialias aus: bringt bei Splats nichts und kostet Leistung (wie SuperSplat)
const app = new pc.Application(canvas, { graphicsDeviceOptions: { antialias: false } });
app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
addEventListener('resize', () => app.resizeCanvas());

const camera = new pc.Entity('camera');
camera.addComponent('camera', { clearColor: new pc.Color(0.066, 0.078, 0.094), nearClip: 0.01, farClip: 5000, fov: 65 });
app.root.addChild(camera);

const controls = new FlyControls(canvas, camera);
let splat = null, stl = null, collider = null;
let plyRot = 180, stlRot = 180; // 3DGS/COLMAP ist Y-nach-unten

const status = text => { $('status').textContent = text; };
const radius = () => Math.max(0.01, Number($('radius').value) || 0.2);

function orient(entity, rotX) {
  // Basis: 180° um Z (SuperSplat-Konvention), rotX als Zusatzkorrektur
  const q = new pc.Quat().setFromAxisAngle(pc.Vec3.RIGHT, rotX - 180);
  entity.setRotation(q.mul(new pc.Quat().setFromEulerAngles(0, 0, 180)));
}

function rebuildCollider() {
  collider = stl ? new Collider(stl.positions, stl.entity.getWorldTransform()) : null;
}

async function open(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  status(`Lade ${file.name} …`);
  try {
    if (ext === 'ply') {
      const next = await loadSplat(app, file);
      splat?.destroy();
      splat = next;
      orient(splat.entity, plyRot);
      splat.entity.enabled = $('showPly').checked;
      controls.frame(splat);
    } else if (ext === 'stl') {
      const next = await loadStl(app, file);
      stl?.destroy();
      stl = next;
      orient(stl.entity, stlRot);
      stl.entity.enabled = $('showStl').checked;
      rebuildCollider();
      if (!splat) controls.frame(stl);
    } else throw new Error('Nur .ply und .stl werden unterstützt.');
    status(`${file.name} geladen.`);
  } catch (e) {
    console.error(e);
    status(`Fehler: ${e.message ?? e}`);
  }
}

for (const id of ['plyFile', 'stlFile']) {
  $(id).onchange = e => { if (e.target.files[0]) open(e.target.files[0]); e.target.value = ''; };
}
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => {
  e.preventDefault();
  for (const f of [...e.dataTransfer.files]) await open(f);
});
$('showPly').onchange = e => { if (splat) splat.entity.enabled = e.target.checked; };
$('showStl').onchange = e => { if (stl) stl.entity.enabled = e.target.checked; };
$('rotPly').onclick = () => { plyRot = (plyRot + 90) % 360; if (splat) orient(splat.entity, plyRot); };
$('rotStl').onclick = () => { stlRot = (stlRot + 90) % 360; if (stl) { orient(stl.entity, stlRot); rebuildCollider(); } };
$('reset').onclick = () => controls.reset();

app.on('update', dt => controls.update(Math.min(dt, 0.1), $('collide').checked ? collider : null, radius()));
app.start();

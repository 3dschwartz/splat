import * as pc from 'playcanvas';

export async function loadSplat(app, file) {
  // .sog (SuperSplat) liest die Engine selbst; sie erkennt das Format an der Endung
  if (/\.ply$/i.test(file.name)) {
    const header = await file.slice(0, 65536).text();
    if (!/f_dc_0|packed_position/.test(header)) throw new Error('PLY enthält keine Gaussian Splats.');
  }
  const url = URL.createObjectURL(file);
  const asset = new pc.Asset(file.name, 'gsplat', { url, filename: file.name.toLowerCase() });
  try {
    await new Promise((resolve, reject) => {
      asset.once('load', resolve);
      asset.once('error', reject);
      app.assets.add(asset);
      app.assets.load(asset);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  const entity = new pc.Entity(file.name);
  entity.addComponent('gsplat', { asset });
  app.root.addChild(entity);
  return {
    entity,
    aabb: asset.resource.aabb,
    centers: () => asset.resource.centers,
    destroy() { entity.destroy(); app.assets.remove(asset); asset.unload(); }
  };
}

// Liefert die Eckpunkte als Float32Array (9 Werte pro Dreieck), binär oder ASCII
function parseStl(buffer) {
  const view = new DataView(buffer);
  const count = buffer.byteLength >= 84 ? view.getUint32(80, true) : 0;
  if (count && buffer.byteLength === 84 + count * 50) {
    const out = new Float32Array(count * 9);
    for (let t = 0; t < count; t++) {
      for (let i = 0; i < 9; i++) out[t * 9 + i] = view.getFloat32(84 + t * 50 + 12 + i * 4, true);
    }
    return out;
  }
  const values = [];
  for (const m of new TextDecoder().decode(buffer).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) {
    values.push(+m[1], +m[2], +m[3]);
  }
  if (!values.length || values.length % 9) throw new Error('STL ist ungültig oder leer.');
  return new Float32Array(values);
}

export async function loadStl(app, file) {
  const positions = parseStl(await file.arrayBuffer());
  const mesh = new pc.Mesh(app.graphicsDevice);
  mesh.setPositions(positions);
  mesh.update(pc.PRIMITIVE_TRIANGLES);

  const material = new pc.StandardMaterial();
  material.useLighting = false;
  material.diffuse = new pc.Color(0, 0, 0);
  material.emissive = new pc.Color(0, 0.45, 0.22);
  material.cull = pc.CULLFACE_NONE;
  material.blendType = pc.BLEND_NORMAL;
  material.depthWrite = false;
  material.update();

  const instance = new pc.MeshInstance(mesh, material);
  instance.renderStyle = pc.RENDERSTYLE_WIREFRAME;
  const entity = new pc.Entity(file.name);
  // UI-Ebene: wird nach den Splats gezeichnet, damit die Transparenz stabil bleibt
  entity.addComponent('render', { meshInstances: [instance], layers: [pc.LAYERID_UI] });
  app.root.addChild(entity);
  const setOpacity = value => { material.opacity = value; material.update(); };
  return { entity, positions, aabb: mesh.aabb, setOpacity, destroy() { entity.destroy(); material.destroy(); } };
}

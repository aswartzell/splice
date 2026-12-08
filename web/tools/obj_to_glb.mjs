// Converts the IfcOpenShell OBJ export (Assets/Models/work.obj + work.mtl) into the
// compressed GLB the web viewer loads.
//
//   cd web/tools && npm install
//   node obj_to_glb.mjs ../../Assets/Models/work.obj ../data/model.glb
//
// Every OBJ group ("Family:Type:RevitID", sometimes with a "_Part" or ":2" suffix)
// becomes one node named after the group, with extras.id set to the Revit element ID.
// The OBJ is Z-up in metres; glTF is Y-up, so (x, y, z) becomes (x, z, -y).

import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, weld, prune, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const [objPath, outPath] = process.argv.slice(2);
if (!objPath || !outPath) {
  console.error('usage: node obj_to_glb.mjs work.obj model.glb');
  process.exit(1);
}

// ---- MTL ------------------------------------------------------------------
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const mtls = {};
const mtlPath = objPath.replace(/\.obj$/i, '.mtl');
if (fs.existsSync(mtlPath)) {
  let cur = null;
  for (const raw of fs.readFileSync(mtlPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('newmtl ')) mtls[(cur = line.slice(7))] = { kd: [0.7, 0.7, 0.7], d: 1 };
    else if (cur && line.startsWith('Kd ')) mtls[cur].kd = line.split(/\s+/).slice(1, 4).map(Number);
    else if (cur && line.startsWith('d ')) mtls[cur].d = Number(line.split(/\s+/)[1]);
  }
}

// ---- OBJ ------------------------------------------------------------------
const V = [], N = [];
const groups = new Map(); // name -> Map(material -> {pos:[], nrm:[]})
let group = null, mtl = 'default';

const bucket = () => {
  if (!group) group = '(ungrouped)';
  if (!groups.has(group)) groups.set(group, new Map());
  const g = groups.get(group);
  if (!g.has(mtl)) g.set(mtl, { pos: [], nrm: [] });
  return g.get(mtl);
};

for (const raw of fs.readFileSync(objPath, 'utf8').split(/\r?\n/)) {
  if (raw.startsWith('v ')) {
    const [x, y, z] = raw.slice(2).trim().split(/\s+/).map(Number);
    V.push([x, z, -y]);
  } else if (raw.startsWith('vn ')) {
    const [x, y, z] = raw.slice(3).trim().split(/\s+/).map(Number);
    N.push([x, z, -y]);
  } else if (raw.startsWith('g ')) {
    group = raw.slice(2).trim();
  } else if (raw.startsWith('usemtl ')) {
    mtl = raw.slice(7).trim();
  } else if (raw.startsWith('f ')) {
    const verts = raw.slice(2).trim().split(/\s+/).map((t) => {
      const [vi, , ni] = t.split('/');
      const v = parseInt(vi, 10), n = ni ? parseInt(ni, 10) : NaN;
      return [v < 0 ? V.length + v : v - 1, Number.isNaN(n) ? -1 : n < 0 ? N.length + n : n - 1];
    });
    const b = bucket();
    for (let i = 1; i + 1 < verts.length; i++) {
      for (const [vi, ni] of [verts[0], verts[i], verts[i + 1]]) {
        b.pos.push(...V[vi]);
        b.nrm.push(...(ni >= 0 ? N[ni] : [0, 1, 0]));
      }
    }
  }
}

// ---- glTF -----------------------------------------------------------------
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('Splice');
const materials = new Map();

const materialFor = (name) => {
  if (materials.has(name)) return materials.get(name);
  const m = mtls[name] || { kd: [0.7, 0.7, 0.7], d: 1 };
  const mat = doc
    .createMaterial(name)
    .setBaseColorFactor([...m.kd.map(srgbToLinear), m.d])
    .setRoughnessFactor(0.85)
    .setMetallicFactor(0)
    .setDoubleSided(true);
  if (m.d < 1) mat.setAlphaMode('BLEND');
  materials.set(name, mat);
  return mat;
};

const idOf = (name) => {
  const parts = name.split(':');
  return parts.length >= 3 ? parts[2].split('_')[0] : null;
};

let tris = 0;
for (const [name, byMat] of groups) {
  const mesh = doc.createMesh(name);
  for (const [matName, { pos, nrm }] of byMat) {
    if (!pos.length) continue;
    tris += pos.length / 9;
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrm)).setBuffer(buffer))
      .setMaterial(materialFor(matName));
    mesh.addPrimitive(prim);
  }
  const node = doc.createNode(name).setMesh(mesh);
  const id = idOf(name);
  if (id) node.setExtras({ id });
  scene.addChild(node);
}

await MeshoptEncoder.ready;
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({
  method: EXTMeshoptCompression.EncoderMethod.QUANTIZE,
});
await doc.transform(
  dedup(),
  weld(),
  prune(),
  quantize({ quantizePosition: 14, quantizeNormal: 8 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(path.dirname(outPath), { recursive: true });
await io.write(outPath, doc);
console.log(`${groups.size} objects, ${tris} triangles, ${materials.size} materials -> ${outPath} (${fs.statSync(outPath).size} bytes)`);

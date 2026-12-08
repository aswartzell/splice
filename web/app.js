// Splice web viewer: a browser port of the 2016 Unity viewer (Assets/*.cs).
// Loads the Revit parameter export (Data/SpliceTester.txt) and the IFC model (data/model.glb),
// joins them on the Revit element ID, and lets you search, inspect, fly to and edit elements.

import * as THREE from './vendor/three.bundle.js';

const DATA_URL = '../Data/SpliceTester.txt';
const MODEL_URL = 'data/model.glb';
const EDITS_KEY = 'splice.edits.v1';
const MAX_RESULTS = 200;

const $ = (id) => document.getElementById(id);
const ui = {
  canvas: $('scene'), viewport: $('viewport'), loading: $('loading'),
  q: $('q'), field: $('field'), search: $('search'), count: $('count'), results: $('results'),
  details: $('details'), detailsTitle: $('details-title'), detailsNote: $('details-note'),
  detailsList: $('details-list'), detailsForm: $('details-form'),
  edit: $('edit'), save: $('save'), cancel: $('cancel'), goto: $('goto'), close: $('details-close'),
  orbitBtn: $('mode-orbit'), walkBtn: $('mode-walk'), xray: $('xray'), resetView: $('reset-view'),
  walkHint: $('walk-hint'), exportBtn: $('export'), resetEdits: $('reset-edits'), editsStatus: $('edits-status'),
};

// ---------------------------------------------------------------------------
// Data: one element per line, "KEY:value" pairs separated by commas (as FileReader in UIManager.cs)

let records = [];            // original records, in file order
const byId = new Map();      // id -> original record
let edits = loadEdits();     // id -> { KEY: value } overrides saved in this browser

function parseData(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const rec = {};
    for (const pair of line.split(',')) {
      const i = pair.indexOf(':');
      if (i > 0) rec[pair.slice(0, i)] = pair.slice(i + 1);
    }
    if (rec.ID) out.push(rec);
  }
  return out;
}

function loadEdits() {
  try { return JSON.parse(localStorage.getItem(EDITS_KEY)) || {}; } catch { return {}; }
}
function storeEdits() {
  try { localStorage.setItem(EDITS_KEY, JSON.stringify(edits)); } catch { /* private mode: edits last until reload */ }
  updateEditsStatus();
}
const record = (id) => (byId.has(id) ? { ...byId.get(id), ...(edits[id] || {}) } : null);

function updateEditsStatus() {
  const n = Object.keys(edits).length;
  ui.editsStatus.textContent = n
    ? `${n} element${n === 1 ? '' : 's'} edited. Edits are saved in this browser.`
    : 'Select an element and choose Edit to change its data.';
  ui.resetEdits.disabled = n === 0;
}

// ---------------------------------------------------------------------------
// Scene

const renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = skyTexture();

const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 3000);
const orbit = new THREE.OrbitControls(camera, ui.canvas);
orbit.enableDamping = true;
orbit.dampingFactor = 0.08;
orbit.screenSpacePanning = true;
const walk = new THREE.PointerLockControls(camera, ui.canvas);

scene.add(new THREE.HemisphereLight(0xdfeaf5, 0x8a8478, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

function skyTexture() {
  // A vertical gradient like Unity's default sky in the original screenshots.
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#6f98c4');
  grad.addColorStop(0.55, '#b9cde0');
  grad.addColorStop(1, '#e4e9ee');
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function resize() {
  const { clientWidth: w, clientHeight: h } = ui.viewport;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(ui.viewport);

// ---------------------------------------------------------------------------
// Model

const elements = new Map();  // id -> [Object3D]
const meshes = [];           // every mesh, for picking and material swaps
const modelBox = new THREE.Box3();
let homeView = null;

// Drawn on top of everything else so the selection stays visible behind walls and floors,
// as the "Outlined" shader did in GeometryManager.cs.
const highlightMat = new THREE.MeshStandardMaterial({
  color: 0xe3007d, emissive: 0xe3007d, emissiveIntensity: 0.45, roughness: 0.6, side: THREE.DoubleSide,
  transparent: true, opacity: 0.9, depthTest: false, depthWrite: false,
});
const ghostMat = new THREE.MeshStandardMaterial({
  color: 0xc8d2dc, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide,
});

function idOfObject(obj) {
  for (let o = obj; o; o = o.parent) if (o.userData && o.userData.id) return { id: String(o.userData.id), node: o };
  return null;
}

async function loadModel() {
  const loader = new THREE.GLTFLoader();
  loader.setMeshoptDecoder(THREE.MeshoptDecoder);
  const gltf = await loader.loadAsync(MODEL_URL, (e) => {
    if (e.total) ui.loading.querySelector('.bar span').style.width = `${(100 * e.loaded) / e.total}%`;
  });
  const root = gltf.scene;
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.receiveShadow = !o.material.transparent;
      o.userData.orig = o.material;
      meshes.push(o);
    }
    if (o.userData && o.userData.id) {
      const id = String(o.userData.id);
      if (!elements.has(id)) elements.set(id, []);
      elements.get(id).push(o);
    }
  });
  scene.add(root);

  modelBox.setFromObject(root);
  const size = modelBox.getSize(new THREE.Vector3());
  const center = modelBox.getCenter(new THREE.Vector3());
  const span = Math.max(size.x, size.z);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 30, span * 30),
    new THREE.MeshStandardMaterial({ color: 0xd8d8d4, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(center.x, modelBox.min.y - 0.02, center.z);
  ground.receiveShadow = true;
  scene.add(ground);

  sun.position.set(center.x + span * 0.6, modelBox.max.y + span, center.z + span * 0.35);
  sun.target.position.copy(center);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -span * 0.85;
  cam.right = cam.top = span * 0.85;
  cam.near = 1;
  cam.far = span * 3;
  cam.updateProjectionMatrix();

  homeView = {
    target: center.clone(),
    position: center.clone().add(new THREE.Vector3(span * 0.8, span * 0.55, span * 0.95)),
  };
  camera.position.copy(homeView.position);
  orbit.target.copy(homeView.target);
  orbit.update();
}

// ---------------------------------------------------------------------------
// Selection, highlight and fly-to (GeometryManager.cs: Search + Teleport)

let selected = null;

function applyMaterials() {
  const sel = selected && elements.get(selected);
  const selSet = new Set();
  if (sel) for (const n of sel) n.traverse((o) => o.isMesh && selSet.add(o));
  for (const m of meshes) {
    const on = selSet.has(m);
    m.material = on ? highlightMat : ui.xray.checked ? ghostMat : m.userData.orig;
    m.renderOrder = on ? 10 : 0;
  }
}

function elementBox(id) {
  const box = new THREE.Box3();
  for (const n of elements.get(id) || []) box.expandByObject(n);
  return box;
}

let flight = null;
function flyTo(id) {
  if (!elements.has(id)) return;
  const box = elementBox(id);
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.75);
  const dist = Math.max(radius * 2.6, 4);
  const from = camera.position.clone();
  const fromTarget = mode === 'orbit' ? orbit.target.clone() : from.clone().add(camera.getWorldDirection(new THREE.Vector3()));

  // Keep the current compass direction but look down on the element at about 35 degrees
  // (nearly level when walking).
  const dir = from.clone().sub(center).setY(0);
  if (dir.lengthSq() < 1e-6) dir.set(1, 0, 1);
  dir.normalize().setY(mode === 'walk' ? 0.15 : 0.7).normalize();
  const to = center.clone().addScaledVector(dir, dist);

  flight = { t: 0, from, to, fromTarget, toTarget: center };
}

function stepFlight(dt) {
  if (!flight) return;
  flight.t = Math.min(1, flight.t + dt / 0.9);
  const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2;
  camera.position.lerpVectors(flight.from, flight.to, k);
  const target = new THREE.Vector3().lerpVectors(flight.fromTarget, flight.toTarget, k);
  if (mode === 'orbit') orbit.target.copy(target);
  else camera.lookAt(target);
  if (flight.t >= 1) flight = null;
}

function select(id, { fly = false, scrollList = true } = {}) {
  selected = id;
  editing = false;
  applyMaterials();
  showDetails();
  markCurrentResult(scrollList);
  history.replaceState(null, '', id ? `#id=${encodeURIComponent(id)}` : location.pathname + location.search);
  if (id && fly) flyTo(id);
}

// ---------------------------------------------------------------------------
// Details card (UIManager.cs: ShowDetails, with the Edit button that was never finished)

let editing = false;

function showDetails() {
  const id = selected;
  if (!id) { ui.details.hidden = true; return; }
  ui.details.hidden = false;
  const rec = record(id);
  const inModel = elements.has(id);
  const list = ui.detailsList;
  list.replaceChildren();

  if (rec) {
    ui.detailsTitle.textContent = rec.FAMILY || `Element ${id}`;
    const original = byId.get(id);
    for (const key of Object.keys(original)) {
      const dt = document.createElement('dt');
      dt.textContent = key;
      const dd = document.createElement('dd');
      if (editing && key !== 'ID') {
        const input = document.createElement('input');
        input.name = key;
        input.value = rec[key];
        input.setAttribute('aria-label', key);
        dd.append(input);
      } else {
        dd.textContent = rec[key];
        if (edits[id] && key in edits[id]) dd.classList.add('edited');
      }
      list.append(dt, dd);
    }
    ui.detailsNote.hidden = inModel;
    ui.detailsNote.textContent = 'This element is in the data but not in the 3D model.';
  } else {
    // In the model but not in the parameter file: show what the object name tells us.
    const name = elements.get(id)?.[0]?.name || '';
    const [family, type] = name.replace(/_/g, ' ').split(':');
    ui.detailsTitle.textContent = family || `Element ${id}`;
    for (const [k, v] of [['ID', id], ['FAMILY', family || ''], ['TYPE', type || '']]) {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      list.append(dt, dd);
    }
    ui.detailsNote.hidden = false;
    ui.detailsNote.textContent = 'No data for this element in the parameter file. Family and type come from the model.';
  }

  ui.edit.hidden = editing || !rec;
  ui.save.hidden = ui.cancel.hidden = !editing;
  ui.goto.hidden = editing;
  ui.goto.disabled = !inModel;
  if (editing) list.querySelector('input')?.focus();
}

ui.edit.addEventListener('click', () => { editing = true; showDetails(); });
ui.cancel.addEventListener('click', () => { editing = false; showDetails(); });
ui.close.addEventListener('click', () => select(null));
ui.goto.addEventListener('click', () => selected && flyTo(selected));
ui.detailsForm.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && editing) { e.stopPropagation(); editing = false; showDetails(); }
});
ui.detailsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const id = selected;
  const original = byId.get(id);
  const changes = {};
  for (const input of ui.detailsList.querySelectorAll('input')) {
    // Commas and colons are the file's separators, so keep them out of values.
    const v = input.value.replace(/[,:\r\n]/g, ' ').trim();
    if (v !== original[input.name]) changes[input.name] = v;
  }
  if (Object.keys(changes).length) edits[id] = changes; else delete edits[id];
  storeEdits();
  editing = false;
  showDetails();
  runSearch({ keepScroll: true });
});

// ---------------------------------------------------------------------------
// Search (UIManager.cs: Search, filtered on FAMILY by default)

function runSearch({ keepScroll = false } = {}) {
  const term = ui.q.value.trim().toLowerCase();
  const field = ui.field.value;
  const hits = [];
  for (const orig of records) {
    const rec = record(orig.ID);
    const values = field === '*' ? Object.values(rec) : [rec[field] ?? ''];
    if (values.some((v) => v.toLowerCase().includes(term))) hits.push(rec);
  }
  // Elements you can fly to come first; otherwise keep the file's order.
  hits.sort((a, b) => elements.has(b.ID) - elements.has(a.ID));

  const scroll = ui.results.scrollTop;
  ui.results.replaceChildren();
  const inModel = hits.filter((r) => elements.has(r.ID)).length;
  ui.count.textContent = hits.length
    ? `${hits.length.toLocaleString()} element${hits.length === 1 ? '' : 's'}, ${inModel.toLocaleString()} in the model`
    : `No ${field === '*' ? 'elements' : ui.field.selectedOptions[0].text.toLowerCase() + ' names'} match “${ui.q.value.trim()}”.`;

  for (const rec of hits.slice(0, MAX_RESULTS)) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = rec.ID;
    const t = document.createElement('span'); t.className = 't'; t.textContent = rec.FAMILY || rec.ID;
    const d = document.createElement('span'); d.className = 'd';
    d.textContent = [rec.TYPE, rec.LEVEL || 'No associated level'].filter(Boolean).join(' · ');
    if (!elements.has(rec.ID)) {
      const nm = document.createElement('span'); nm.className = 'nomodel'; nm.textContent = ' · not in model';
      d.append(nm);
    }
    b.append(t, d);
    b.addEventListener('click', () => select(rec.ID, { fly: true, scrollList: false }));
    li.append(b);
    ui.results.append(li);
  }
  if (hits.length > MAX_RESULTS) {
    const li = document.createElement('li');
    li.className = 'more';
    li.textContent = `Showing the first ${MAX_RESULTS}. Refine the search to see the other ${(hits.length - MAX_RESULTS).toLocaleString()}.`;
    ui.results.append(li);
  }
  if (keepScroll) ui.results.scrollTop = scroll;
  markCurrentResult(false);
}

function markCurrentResult(scrollIntoView) {
  for (const b of ui.results.querySelectorAll('button[data-id]')) {
    const on = b.dataset.id === selected;
    b.setAttribute('aria-current', on ? 'true' : 'false');
    if (on && scrollIntoView) b.scrollIntoView({ block: 'nearest' });
  }
}

ui.search.addEventListener('submit', (e) => { e.preventDefault(); runSearch(); });
let searchTimer;
ui.q.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 150); });
ui.field.addEventListener('change', () => runSearch());

// ---------------------------------------------------------------------------
// Export and reset

ui.exportBtn.addEventListener('click', () => {
  const lines = records.map((orig) => {
    const rec = record(orig.ID);
    return Object.keys(orig).map((k) => `${k}:${rec[k]}`).join(',');
  });
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'SpliceTester.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

ui.resetEdits.addEventListener('click', () => {
  const n = Object.keys(edits).length;
  if (!n || !confirm(`Discard the edits to ${n} element${n === 1 ? '' : 's'}?`)) return;
  edits = {};
  storeEdits();
  editing = false;
  showDetails();
  runSearch({ keepScroll: true });
});

// ---------------------------------------------------------------------------
// Navigation: orbit, or walk with mouse look and WASD (GameManager.cs paused/walked with Esc)

let mode = 'orbit';
const keys = new Set();

function setMode(next) {
  if (next === mode) return;
  mode = next;
  flight = null;
  ui.orbitBtn.classList.toggle('on', mode === 'orbit');
  ui.walkBtn.classList.toggle('on', mode === 'walk');
  ui.orbitBtn.setAttribute('aria-pressed', String(mode === 'orbit'));
  ui.walkBtn.setAttribute('aria-pressed', String(mode === 'walk'));
  orbit.enabled = mode === 'orbit';
  ui.walkHint.hidden = mode !== 'walk';
  if (mode === 'orbit') {
    walk.unlock();
    const ahead = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(8);
    orbit.target.copy(camera.position).add(ahead);
    orbit.update();
  } else {
    camera.lookAt(orbit.target);
  }
}

ui.orbitBtn.addEventListener('click', () => setMode('orbit'));
ui.walkBtn.addEventListener('click', () => setMode('walk'));
ui.xray.addEventListener('change', applyMaterials);
ui.resetView.addEventListener('click', () => {
  if (!homeView) return;
  setMode('orbit');
  flight = { t: 0, from: camera.position.clone(), to: homeView.position.clone(), fromTarget: orbit.target.clone(), toTarget: homeView.target.clone() };
});

walk.addEventListener('lock', () => { ui.walkHint.hidden = true; });
walk.addEventListener('unlock', () => { keys.clear(); ui.walkHint.hidden = mode !== 'walk'; });

const isTyping = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
window.addEventListener('keydown', (e) => {
  if (e.key === '/' && !isTyping(e)) { e.preventDefault(); ui.q.focus(); return; }
  if (mode === 'walk' && !isTyping(e)) keys.add(e.code);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

function stepWalk(dt) {
  if (mode !== 'walk' || !walk.isLocked) return;
  const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 12 : 4) * dt;
  const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const u = (keys.has('KeyE') || keys.has('Space') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
  if (f || r || u) flight = null;
  walk.moveForward(f * speed);
  walk.moveRight(r * speed);
  camera.position.y += u * speed;
}

// Click (not drag) on the model to select what is under the pointer.
const raycaster = new THREE.Raycaster();
let down = null;
ui.canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
ui.canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
  down = null;
  if (mode === 'walk') {
    if (!walk.isLocked) walk.lock();
    return;
  }
  const rect = ui.canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const pickable = ui.xray.checked && selected ? meshes.filter((m) => m.material === highlightMat) : meshes;
  const hit = raycaster.intersectObjects(pickable, false)[0];
  const found = hit && idOfObject(hit.object);
  select(found ? found.id : null);
});

// ---------------------------------------------------------------------------
// Start

const timer = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  stepFlight(dt);
  stepWalk(dt);
  if (mode === 'orbit') orbit.update();
  renderer.render(scene, camera);
});

(async () => {
  resize();
  updateEditsStatus();
  try {
    const [text] = await Promise.all([
      fetch(DATA_URL).then((r) => { if (!r.ok) throw new Error(`data: HTTP ${r.status}`); return r.text(); }),
      loadModel(),
    ]);
    records = parseData(text);
    for (const r of records) byId.set(r.ID, r);
  } catch (err) {
    console.error(err);
    ui.loading.querySelector('p').textContent = `Could not load the viewer (${err.message}).`;
    return;
  }
  ui.loading.classList.add('done');
  runSearch();
  selectFromHash();
  window.addEventListener('hashchange', selectFromHash);
})();

function selectFromHash() {
  const m = location.hash.match(/id=([^&]+)/);
  const id = m && decodeURIComponent(m[1]);
  if (id && id !== selected && (byId.has(id) || elements.has(id))) select(id, { fly: true });
}

// ============================================================================
// منطق الجولة: عمارة (دوران/زوم/اختيار دور) ← منظر علوي للشقة (سقف مخفي)
// ← جولة من الباب بمشي حقيقي وpathfinding عبر الأبواب.
// البيانات في data.js، الأثاث والخامات في furniture.js.
// ============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FLOORS, PLATE, floorArea, roomDims, roomAt } from './data.js';
import { buildWalls, decorate, applyMaterials, HIDE_NODES, TOP_HIDE, updateLivingFx, livingFxVisible } from './furniture.js';

const $ = id => document.getElementById(id);
const fmt = n => n.toFixed(1).replace(/\.0$/, '');
const EYE = 1.6; // ارتفاع العين فوق أرضية الدور بالمتر

// ---------- المشهد ----------
const wrap = $('viewerWrap'), gl = $('gl');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 640 ? 1.75 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
gl.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9e6ee);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 300);
camera.position.set(25, 15, 36);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 9.5, 0); controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.52; controls.minDistance = 13; controls.maxDistance = 80;

const hemi = new THREE.HemisphereLight(0xfff2df, 0x7d6c55, 0.42); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0da, 2.6);
sun.position.set(28, 42, 26); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const warm = [];
for (let i = 0; i < 3; i++) { const p = new THREE.PointLight(0xffd9a8, 0, 16, 1.7); scene.add(p); warm.push(p); }

// ---------- مؤثرات ما بعد (postprocessing) ----------
// السلسلة: RenderPass ← Bokeh (اختياري، مطفأ افتراضيًا) ← UnrealBloom
// (عتبة عالية فلا يتوهج إلا LED/emissive القوي) ← OutputPass (ACES + sRGB
// من إعدادات الـrenderer نفسها) ← تدرج لوني خفيف. عند الإيقاف نرسم مباشرة
// بالمسار الأصلي حرفيًا. الـcomposer يُبنى كسولًا أول تفعيل، فالأجهزة
// الضعيفة/الصغيرة لا تخصص render targets أصلًا. المصدر والترخيص والأحجام
// في lib/addons/POSTPROCESSING.md.
renderer.info.autoReset = false; // إحصائيات QA تجمع كل الـpasses لا آخر واحدة
const GradeShader = {
  name: 'WarmGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    saturation: { value: 1.05 },
    contrast: { value: 1.025 },
    warmth: { value: 0.7 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float saturation, contrast, warmth;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      c.rgb *= vec3(1.0 + 0.02 * warmth, 1.0 + 0.006 * warmth, 1.0 - 0.018 * warmth);
      gl_FragColor = c;
    }`,
};
// عتبة 2.3 مضبوطة بلقطات qa-v8-fx/tune-*: عند 1.25-1.8 تتوهج المكتبة
// المضيئة كلها، وعند 2.2-2.6 يبقى توهج شريط الـcove ولمبة LED فقط
const BLOOM = { strength: 0.34, radius: 0.45, threshold: 2.3 };
const DOF = { focus: 3.0, aperture: 0.0016, maxblur: 0.0075 };
let fxMode = 'auto';        // auto | on | off (يُفرض من QA بـ__qa.setFx)
let fxDof = false;          // عمق الميدان: اختياري دائمًا، لا يعمل في auto
let composer = null, bloomPass = null, bokehPass = null, gradePass = null;
let fxPixelRatio = null;
function fxAutoReason() {
  if (Math.min(innerWidth, innerHeight) < 560) return 'small-screen';
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) return 'low-device-memory';
  if (navigator.connection?.saveData) return 'save-data';
  if ((navigator.hardwareConcurrency || 8) <= 4 && innerWidth < 1100) return 'weak-cpu-small-window';
  return null;
}
function fxEnabled() { return fxMode === 'on' || (fxMode === 'auto' && !fxAutoReason()); }
function applyFxSize() {
  if (!composer) return;
  fxPixelRatio = Math.min(renderer.getPixelRatio(), 1.75);
  composer.setPixelRatio(fxPixelRatio);
  composer.setSize(wrap.clientWidth, wrap.clientHeight);
}
function ensureComposer() {
  if (composer) return composer;
  const w = Math.max(1, wrap.clientWidth), h = Math.max(1, wrap.clientHeight);
  // samples=4 يعوّض MSAA الكانفس (antialias) الذي يضيع عند الرسم لـrender target
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    samples: renderer.capabilities.isWebGL2 ? 4 : 0,
  });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bokehPass = new BokehPass(scene, camera, { ...DOF });
  bokehPass.enabled = false;
  composer.addPass(bokehPass);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2),
    BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  applyFxSize();
  return composer;
}
function fxState() {
  const enabled = fxEnabled();
  return {
    mode: fxMode, enabled,
    autoReason: fxMode === 'auto' ? fxAutoReason() : null,
    dof: fxDof,
    dofActive: !!(enabled && fxDof && mode === 'inside'),
    composerReady: !!composer,
    bloom: bloomPass
      ? { strength: bloomPass.strength, radius: bloomPass.radius, threshold: bloomPass.threshold }
      : { ...BLOOM },
    dofParams: { ...DOF },
    grade: gradePass
      ? { saturation: gradePass.uniforms.saturation.value,
          contrast: gradePass.uniforms.contrast.value,
          warmth: gradePass.uniforms.warmth.value }
      : { saturation: 1.05, contrast: 1.025, warmth: 0.7 },
    pixelRatio: fxPixelRatio,
    size: { width: wrap.clientWidth, height: wrap.clientHeight },
  };
}
function setFx(v) {
  if (v === 'on' || v === 'off' || v === 'auto') fxMode = v;
  if (fxEnabled()) ensureComposer();
  return fxState();
}
function setDof(v) {
  fxDof = !!v;
  if (fxDof && fxEnabled()) ensureComposer();
  return fxState();
}

// صناديق اختيار الأدوار على العمارة
const pickBoxes = FLOORS.map((f, i) => {
  const h = f.id === 'roof' ? 2.6 : f.height;
  const m = new THREE.Mesh(new THREE.BoxGeometry(17, h, 11),
    new THREE.MeshBasicMaterial({ color: 0x8aa583, transparent: true, opacity: 0, depthWrite: false }));
  m.position.set(0, f.base + h / 2, 0); m.userData.floor = i; m.visible = false;
  scene.add(m); return m;
});

// ---------- تحميل الموديلات كسولًا مع كاش ----------
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map(); const CACHE_MAX = 3;
let loadSeq = 0, loadAbort = null, currentModel = null, exteriorModel = null, loadingCount = 0;
function disposeModel(obj) {
  obj.traverse(o => {
    if (o.isMesh) {
      o.geometry?.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach(k => m[k]?.dispose());
        m.dispose?.();
      });
    }
  });
}
async function loadModel(id, txt) {
  if (cache.has(id)) { const o = cache.get(id); cache.delete(id); cache.set(id, o); return o; }
  const seq = ++loadSeq;
  loadAbort?.abort(); loadAbort = new AbortController();
  loadingCount++;
  $('loading').style.display = 'flex'; $('loadTxt').textContent = txt;
  try {
    const res = await fetch(`models/${id}.glb`, { signal: loadAbort.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const total = +res.headers.get('content-length') || 0;
    const reader = res.body.getReader(); const chunks = []; let got = 0;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      chunks.push(value); got += value.length;
      if (total) $('loadTxt').textContent = `${txt} ${Math.round(got / total * 100)}٪`;
    }
    const buf = await new Blob(chunks).arrayBuffer();
    const g = await new Promise((res2, rej) => loader.parse(buf, '', res2, rej));
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      let glass = false;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
        m.side = THREE.DoubleSide;
        if ('envMapIntensity' in m) m.envMapIntensity = 0.3;
        if (m.transparent || m.transmission > 0) glass = true;
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach(k => { if (m[k]) m[k].anisotropy = maxAniso; });
      });
      o.castShadow = !glass; o.receiveShadow = true;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const gs = o.geometry.boundingBox.getSize(new THREE.Vector3()), ws = o.getWorldScale(new THREE.Vector3());
      if (gs.x * ws.x > 6 && gs.z * ws.z > 4 && gs.y * ws.y < 0.6) o.castShadow = false;
    });
    if (seq !== loadSeq) throw new DOMException('superseded', 'AbortError');
    cache.set(id, g.scene);
    while (cache.size > CACHE_MAX) {
      const [oldId, oldObj] = cache.entries().next().value;
      if (oldObj === currentModel) break;
      cache.delete(oldId); disposeModel(oldObj);
    }
    loadingCount--; $('loading').style.display = 'none';
    return g.scene;
  } catch (err) {
    loadingCount--; if (seq === loadSeq) $('loading').style.display = 'none';
    throw err;
  }
}

// ---------- صالة مخبوزة الإضاءة (Blender Cycles lightmap) ----------
// النور الناعم والظلال وانعكاس المكتبة مخبوزة في 4 صفحات لايتماب 2048
// (blender-baked/manifest.json) بدل إضاءة المتصفح التقريبية.
let bakedLiving = null, bakedLightmaps = null;
async function loadBakedLiving() {
  if (bakedLiving) return bakedLiving;
  const model = await loadModel('living-baked', 'بنجهّز الصالة المخبوزة…');
  if (!bakedLightmaps) {
    const tl = new THREE.TextureLoader();
    bakedLightmaps = await Promise.all([0, 1, 2, 3].map(n =>
      tl.loadAsync(`textures/baked/living-lightmap-${n}.webp`)));
    bakedLightmaps.forEach(t => {
      t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.channel = 1;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    });
  }
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = false; o.receiveShadow = false; // الظلال مخبوزة أصلًا
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      const page = /__LM(\d)$/.exec(m.name || '');
      if (page && 'lightMap' in m) {
        m.lightMap = bakedLightmaps[+page[1]];
        m.lightMapIntensity = 33.0; // 10.5 (تطبيع خبز v9) × π (Cycles/Three)
      }
      if ('envMapIntensity' in m) m.envMapIntensity = 0.15;
      // الستائر مخبوزة غامقة (ورا إضاءة الشباك، لا transmission في الخبز)
      if (m.name === 'PillowCream__LM2' || m.name === 'SheerCurtain__LM2') {
        m.emissive = new THREE.Color(0xffe9c8); m.emissiveIntensity = 0.35;
      }
      if (m.name === 'SheerCurtain__LM2') m.depthWrite = false;
      m.needsUpdate = true;
    });
  });
  bakedLiving = model;
  return model;
}

// ---------- الحالة ----------
let mode = 'exterior';           // exterior | top | inside
let floorIdx = -1, floor = null;
let floorGroup = null;           // موديل الدور + حوائط + إضافات
let topHidden = [];              // عقد السقف/الواجهة المخفية في العلوي
let yaw = 0, pitch = 0;
let selectedRoom = null;         // الغرفة المختارة/المُشار إليها في العلوي
let currentRoom = null;          // غرفة الزائر فعليًا (من موضعه فقط)
let showDims = true, dimsExplicit = false;
let anim = null;                 // انتقال كاميرا
let walk = null;                 // مشي على مسار
let topCam = { az: 0, pol: 0.34, r: 20 };
let grid = null, navBusy = false;
const plan = () => ({ x: camera.position.x, y: -camera.position.z });
const yawFor = (dx, dy) => Math.atan2(-dx, dy);

// ---------- شبكة المشي وA* ----------
const CELL = 0.2, RADIUS = 0.26;
function buildGrid(f) {
  const nx = Math.ceil((PLATE.x2 - PLATE.x1) / CELL), ny = Math.ceil((PLATE.y2 - PLATE.y1) / CELL);
  const blocked = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = PLATE.x1 + (i + 0.5) * CELL, y = PLATE.y1 + (j + 0.5) * CELL;
    if (!walkablePoint(f, x, y, RADIUS)) blocked[j * nx + i] = 1;
  }
  return { nx, ny, blocked };
}
function walkablePoint(f, x, y, r = RADIUS) {
  if (x < PLATE.x1 + 0.24 || x > PLATE.x2 - 0.24 || y < PLATE.y1 + 0.24 || y > PLATE.y2 - 0.24) return false;
  for (const o of f.obstacles)
    if (x > o[0] - r && x < o[1] + r && y > o[2] - r && y < o[3] + r) return false;
  for (const w of f.walls) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len2 = dx * dx + dy * dy;
    let t = len2 ? ((x - w.x1) * dx + (y - w.y1) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = w.x1 + dx * t, py = w.y1 + dy * t;
    const dist = Math.hypot(x - px, y - py);
    if (dist < r + 0.06) {
      const along = Math.abs(dx) > Math.abs(dy) ? x : y;
      const inDoor = (w.doors || []).some(d => Math.abs(along - d.at) < d.width / 2 - 0.04);
      if (!inDoor) return false;
    }
  }
  return true;
}
function nearestWalkable(f, x, y) {
  if (walkablePoint(f, x, y)) return { x, y };
  for (let rad = 0.12; rad <= 2.6; rad += 0.12)
    for (let a = 0; a < 16; a++) {
      const nx = x + Math.cos(a / 16 * Math.PI * 2) * rad, ny = y + Math.sin(a / 16 * Math.PI * 2) * rad;
      if (walkablePoint(f, nx, ny)) return { x: nx, y: ny };
    }
  return null;
}
function findPath(f, sx, sy, tx, ty) {
  const start = nearestWalkable(f, sx, sy), goal = nearestWalkable(f, tx, ty);
  if (!start || !goal) return null;
  if (!grid || grid.floorId !== f.id) { grid = buildGrid(f); grid.floorId = f.id; }
  const { nx, ny, blocked } = grid;
  const cellOf = p => [Math.max(0, Math.min(nx - 1, Math.floor((p.x - PLATE.x1) / CELL))),
                       Math.max(0, Math.min(ny - 1, Math.floor((p.y - PLATE.y1) / CELL)))];
  let [six, siy] = cellOf(start), [gix, giy] = cellOf(goal);
  const free = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !blocked[j * nx + i];
  const snap = (i, j) => {
    if (free(i, j)) return [i, j];
    for (let r = 1; r < 14; r++)
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++)
        if (free(i + di, j + dj)) return [i + di, j + dj];
    return [i, j];
  };
  [six, siy] = snap(six, siy); [gix, giy] = snap(gix, giy);
  const key = (i, j) => j * nx + i;
  const open = new Map(), came = new Map(), gScore = new Map();
  const h = (i, j) => Math.hypot(i - gix, j - giy);
  gScore.set(key(six, siy), 0); open.set(key(six, siy), h(six, siy));
  const DIRS = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
  let found = false, guard = 0;
  while (open.size && guard++ < 20000) {
    let bestK = null, bestV = Infinity;
    for (const [k, v] of open) if (v < bestV) { bestV = v; bestK = k; }
    const ci = bestK % nx, cj = Math.floor(bestK / nx);
    open.delete(bestK);
    if (ci === gix && cj === giy) { found = true; break; }
    for (const [di, dj, cost] of DIRS) {
      const ni = ci + di, nj = cj + dj;
      if (!free(ni, nj)) continue;
      if (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj))) continue; // لا قطع زوايا
      const nk = key(ni, nj), ng = gScore.get(bestK) + cost;
      if (ng < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, ng); came.set(nk, bestK); open.set(nk, ng + h(ni, nj));
      }
    }
  }
  if (!found && !(six === gix && siy === giy)) return null;
  const cells = []; let k = key(gix, giy);
  while (k !== undefined) { cells.push([k % nx, Math.floor(k / nx)]); k = came.get(k); }
  cells.reverse();
  let pts = cells.map(([i, j]) => ({ x: PLATE.x1 + (i + 0.5) * CELL, y: PLATE.y1 + (j + 0.5) * CELL }));
  pts = [{ x: start.x, y: start.y }, ...pts, { x: goal.x, y: goal.y }];
  // تنعيم: اختصار بخط نظر مستقيم حيث يمكن
  const los = (a, b) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(1, Math.ceil(d / 0.06));
    for (let s = 1; s < steps; s++)
      if (!walkablePoint(f, a.x + (b.x - a.x) * s / steps, a.y + (b.y - a.y) * s / steps, RADIUS - 0.03)) return false;
    return true;
  };
  const smooth = [pts[0]]; let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !los(pts[i], pts[j])) j--;
    smooth.push(pts[j]); i = j;
  }
  return smooth;
}

// ---------- بطاقات وقياسات ----------
function labelSprite(txt, scale = 1) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(251,247,238,.96)';
  g.beginPath(); g.roundRect(6, 14, 628, 100, 34); g.fill();
  g.strokeStyle = '#b98a3e'; g.lineWidth = 6; g.stroke();
  g.fillStyle = '#3b332a'; g.font = 'bold 50px system-ui,Tahoma,Arial';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 320, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set(1.55 * scale, 0.31 * scale, 1); sp.renderOrder = 99;
  return sp;
}
let dimGroup = null, labelGroup = null;
function dimLine(a, b, txt) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xa87a30, transparent: true, opacity: 0.95 });
  const dir = b.clone().sub(a), len = dir.length();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, len, 8), mat);
  cyl.position.copy(a).add(b).multiplyScalar(0.5);
  cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  cyl.renderOrder = 98; grp.add(cyl);
  [a, b].forEach((pt, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 10), mat);
    cone.position.copy(pt);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
      (i === 0 ? a.clone().sub(b) : b.clone().sub(a)).normalize());
    cone.renderOrder = 98; grp.add(cone);
  });
  const sp = labelSprite(txt, mode === 'top' ? 1.6 : 0.85);
  sp.position.copy(a).add(b).multiplyScalar(0.5); sp.position.y += 0.34;
  grp.add(sp);
  return grp;
}
function drawDims(room) {
  if (dimGroup) { scene.remove(dimGroup); dimGroup = null; }
  if (!showDims || !room || !floor || mode === 'exterior') return;
  if (mode === 'inside' && !dimsExplicit) return;
  const { w, l, main } = roomDims(room);
  const [x1, x2, y1, y2] = main, fy = floor.base + 0.07;
  dimGroup = new THREE.Group();
  // تظليل أرضية الغرفة المختارة
  for (const b of room.bounds) {
    const hl = new THREE.Mesh(new THREE.PlaneGeometry(b[1] - b[0], b[3] - b[2]),
      new THREE.MeshBasicMaterial({ color: 0x8aa583, transparent: true, opacity: 0.2, depthWrite: false }));
    hl.rotation.x = -Math.PI / 2;
    hl.position.set((b[0] + b[1]) / 2, floor.base + 0.045, -(b[2] + b[3]) / 2);
    hl.renderOrder = 3; dimGroup.add(hl);
  }
  dimGroup.add(dimLine(new THREE.Vector3(x1, fy, -y1), new THREE.Vector3(x2, fy, -y1), `العرض ${fmt(w)} م`));
  dimGroup.add(dimLine(new THREE.Vector3(x1, fy, -y1), new THREE.Vector3(x1, fy, -y2), `الطول ${fmt(l)} م`));
  if (mode === 'inside')
    dimGroup.add(dimLine(new THREE.Vector3(x2, floor.base, -y2), new THREE.Vector3(x2, floor.base + floor.height, -y2),
      `الارتفاع ${fmt(floor.height)} م`));
  scene.add(dimGroup);
}
function drawRoomLabels() {
  if (labelGroup) { scene.remove(labelGroup); labelGroup = null; }
  if (mode !== 'top' || !floor) return;
  labelGroup = new THREE.Group();
  for (const r of floor.rooms) {
    const { main } = roomDims(r);
    const sp = labelSprite(r.name, Math.min(1.5, Math.max(0.85, (main[1] - main[0]) / 3.4)));
    sp.position.set((main[0] + main[1]) / 2, floor.base + 0.55, -(main[2] + main[3]) / 2);
    labelGroup.add(sp);
  }
  scene.add(labelGroup);
}
function updateCards() {
  const apt = $('aptCard'), room = $('roomCard');
  if (!floor || mode === 'exterior') { apt.style.display = 'none'; room.style.display = 'none'; return; }
  apt.style.display = 'block';
  apt.innerHTML = `<b>${floor.name}</b><br>مساحة الدور التقديرية من الموديل: ` +
    `<span class="area">≈ <bdi dir="ltr">${fmt(floorArea(floor))}</bdi> م²</span> ` +
    `<small>(<bdi dir="ltr">${fmt(floor.plateW)} × ${fmt(floor.plateD)}</bdi> م)</small>`;
  const r = mode === 'top' ? selectedRoom : currentRoom;
  if (!r) { room.style.display = 'none'; return; }
  const d = roomDims(r);
  room.style.display = 'block';
  room.innerHTML = `<b>${r.name}</b> · <span class="area">≈ <bdi dir="ltr">${fmt(d.area)}</bdi> م²</span><br>` +
    `<bdi dir="ltr">${fmt(d.w)} × ${fmt(d.l)} × ${fmt(floor.height)}</bdi> م ` +
    `<small>عرض×طول×ارتفاع · تقديرية من الموديل</small>`;
}
function markChips() {
  [...$('floorBar').children].forEach((b, j) => b.classList.toggle('active', j === floorIdx));
  const activeId = mode === 'top' ? selectedRoom?.id : currentRoom?.id;
  [...$('roomBar').children].forEach(b => b.classList.toggle('active', b.dataset.room === activeId));
  $('upBtn').disabled = floorIdx >= FLOORS.length - 1;
  $('downBtn').disabled = floorIdx <= 0;
}

// ---------- إضاءة وأجواء كل وضع ----------
function setLighting() {
  const roof = floor?.id === 'roof', dark = floor?.id === 'floor5';
  if (mode === 'exterior' || !floor) {
    scene.background = new THREE.Color(0xd9e6ee);
    renderer.toneMappingExposure = 1.05;
    hemi.intensity = 0.42; sun.intensity = 2.6;
    sun.position.set(28, 42, 26); sun.target.position.set(0, 9, 0);
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 26, bottom: -6, near: 5, far: 110 });
    warm.forEach(p => p.intensity = 0);
  } else {
    scene.background = new THREE.Color(roof ? 0xd9e6ee : 0xf3ead9);
    const living = floor.id === 'floor1';
    // صالة الدور الأول: تعريض أهدى وإضاءة محيطة أقل عشان الخامات ما تتغسلش،
    // والشمس من جهة شباك الحائط الشمال زي مرجع الصالة
    renderer.toneMappingExposure = living ? 0.92 : 1.05;
    hemi.intensity = dark ? 0.4 : living ? 0.14 : 0.58;
    sun.intensity = roof ? 2.6 : living ? 0.4 : 2.05;
    if (living) { sun.position.set(-20, floor.base + 9, -2); sun.target.position.set(-2, floor.base, -2.4); }
    else { sun.position.set(-15, floor.base + 13, 18); sun.target.position.set(1, floor.base, -1); }
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 2, far: 55 });
    warm.forEach((p, j) => {
      p.intensity = roof ? 0 : (dark ? 14 : floor.id === 'floor1' ? 2.5 : 19);
      p.position.set(-5 + j * 5, floor.base + floor.height - 0.45, 0);
    });
  }
  sun.target.updateMatrixWorld();
  sun.shadow.camera.updateProjectionMatrix();
  const sm = innerWidth < 640 ? 1024 : 2048;
  if (sun.shadow.mapSize.x !== sm) {
    sun.shadow.mapSize.set(sm, sm);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  renderer.shadowMap.needsUpdate = true;
}

// ---------- التنقل بين الأوضاع ----------
function topCamPos() {
  const c = new THREE.Vector3(0, floor.base, 0.1);
  return c.add(new THREE.Vector3(
    Math.sin(topCam.pol) * Math.sin(topCam.az),
    Math.cos(topCam.pol),
    Math.sin(topCam.pol) * Math.cos(topCam.az)).multiplyScalar(topCam.r));
}
function fitTopRadius() {
  const aspect = wrap.clientWidth / Math.max(1, wrap.clientHeight);
  const vfov = camera.fov * Math.PI / 180;
  const needW = 8.9 / (Math.tan(vfov / 2) * aspect);
  const needD = 6.4 / Math.tan(vfov / 2);
  return Math.max(15.5, Math.min(36, Math.max(needW, needD)));
}
function transitionTo(toPos, toYaw, toPitch, dur = 1400, arc = 0, onDone = null) {
  const toQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(toPitch, toYaw, 0, 'YXZ'));
  anim = {
    t0: performance.now(), dur, fromPos: camera.position.clone(), toPos,
    fromQuat: camera.quaternion.clone(), toQuat, arc, onDone,
  };
  walk = null;
}
function setModeUI() {
  const inside = mode === 'inside', top = mode === 'top';
  document.body.dataset.mode = mode;
  $('backBtn').style.display = mode === 'exterior' ? 'none' : 'block';
  $('topBtn').style.display = inside ? 'block' : 'none';
  $('startBtn').style.display = top ? 'block' : 'none';
  $('upBtn').style.display = $('downBtn').style.display = mode === 'exterior' ? 'none' : 'block';
  $('dimBtn').style.display = mode === 'exterior' ? 'none' : 'block';
  $('roomBar').style.display = mode === 'exterior' ? 'none' : 'flex';
  $('progress').style.display = mode === 'exterior' ? 'none' : 'block';
  if (floor) $('progress').textContent = `الدور ${floorIdx + 1} من ${FLOORS.length}`;
  $('hint').textContent =
    mode === 'exterior' ? 'اسحب عشان تلف حوالين العمارة، قرّب بالعجلة أو القرص، ودوس على أي دور' :
    top ? 'دوس على غرفة تدخلها، أو ابدأ الجولة من الباب' :
    'اسحب يمين وشمال وفوق وتحت عشان تلف راسك، ودوس دوسة قصيرة على الأرض عشان تمشي لها';
  controls.enabled = mode === 'exterior';
  pickBoxes.forEach(b => b.visible = mode === 'exterior' && !!currentModel);
  topHidden.forEach(o => o.visible = !top);
  updateCards(); markChips(); drawRoomLabels();
  drawDims(top ? selectedRoom : currentRoom);
  setLighting();
}
async function loadFloorGroup(i) {
  floorIdx = i; floor = FLOORS[i];
  const model = await loadModel(floor.id, `بنجهّز ${floor.name}…`);
  if (floorGroup) { scene.remove(floorGroup); }
  if (exteriorModel) scene.remove(exteriorModel); // العمارة الخارجية ما تفضلش فوق الدور
  floorGroup = new THREE.Group();
  currentModel = model;
  if (!model.userData.polished) { applyMaterials(floor.id, model); model.userData.polished = true; }
  topHidden = [];
  model.traverse(o => {
    if (!o.isMesh) return;
    if ((HIDE_NODES[floor.id] || []).includes(o.name)) o.visible = false;
    else if (TOP_HIDE.test(o.name)) { topHidden.push(o); o.visible = true; }
  });
  let baked = null;
  if (floor.id === 'floor1') {
    try { baked = await loadBakedLiving(); }
    catch (e) { if (e?.name === 'AbortError') throw e; baked = null; } // فشل الخبز = صالة إجرائية
  }
  floorGroup.add(model, buildWalls(floor), decorate(floor, { bakedLiving: !!baked }));
  if (baked) {
    floorGroup.add(baked);
    // السقف المخبوز يختفي في العرض العلوي زي سقف موديل الدور
    baked.traverse(o => { if (o.name === 'LivingCeiling') topHidden.push(o); });
  }
  scene.add(floorGroup);
  grid = null;
  // شرائح الغرف
  const bar = $('roomBar'); bar.innerHTML = '';
  for (const r of floor.rooms) {
    const b = document.createElement('button');
    b.textContent = r.name; b.dataset.room = r.id;
    b.onclick = () => { if (mode === 'top') enterRoom(r); else if (mode === 'inside') walkTo(r.spawn[0], r.spawn[1], r); };
    bar.appendChild(b);
  }
  selectedRoom = roomAt(floor, floor.entry.x, floor.entry.y) || floor.rooms[0];
  currentRoom = null;
}
async function enterFloorTop(i, keepCam = false) {
  if (navBusy) return; navBusy = true;
  try { await enterFloorTopInner(i, keepCam); } finally { navBusy = false; }
}
async function enterFloorTopInner(i, keepCam = false) {
  removeEnterBtn();
  if (navigator.vibrate) navigator.vibrate(12);
  try { await loadFloorGroup(i); }
  catch (e) {
    if (e?.name === 'AbortError') return;
    $('hint').textContent = 'حصلت مشكلة في تحميل الدور، دوس على الدور تاني';
    return;
  }
  mode = 'top';
  if (!keepCam) topCam = { az: 0, pol: 0.34, r: fitTopRadius() };
  const toPos = topCamPos();
  const m = new THREE.Matrix4().lookAt(toPos, new THREE.Vector3(0, floor.base, 0.1), new THREE.Vector3(0, 1, 0));
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  setModeUI();
  transitionTo(toPos, e.y, e.x, 1500, 2.5);
}
function enterRoom(room) {
  if (!floor) return;
  selectedRoom = room;
  const [sx, sy] = room.spawn;
  const ty = yawFor(room.look[0] - sx, room.look[1] - sy);
  mode = 'inside';
  currentRoom = roomAt(floor, sx, sy) || room;
  setModeUI();
  transitionTo(new THREE.Vector3(sx, floor.base + EYE, -sy), ty, room.pitch ?? -0.04, 1600, 1.2);
}
function startTour() {
  if (!floor) return;
  const e = floor.entry;
  mode = 'inside';
  currentRoom = roomAt(floor, e.x, e.y);
  setModeUI();
  transitionTo(new THREE.Vector3(e.x, floor.base + EYE, -e.y),
    yawFor(e.lookX - e.x, e.lookY - e.y), -0.03, 1600, 1.2);
}
function showTop() {
  if (!floor) return;
  mode = 'top';
  topCam.r = fitTopRadius();
  const toPos = topCamPos();
  const m = new THREE.Matrix4().lookAt(toPos, new THREE.Vector3(0, floor.base, 0.1), new THREE.Vector3(0, 1, 0));
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  selectedRoom = currentRoom || selectedRoom;
  setModeUI();
  transitionTo(toPos, e.y, e.x, 1400, 1.5);
}
async function showExterior() {
  removeEnterBtn();
  let model;
  try { model = await loadModel('exterior', 'بنجهّز العمارة…'); }
  catch (e) { if (e?.name !== 'AbortError') $('hint').textContent = 'حصلت مشكلة في تحميل العمارة، حاول تاني'; return; }
  if (floorGroup) { scene.remove(floorGroup); floorGroup = null; }
  currentModel = model; exteriorModel = model; scene.add(model);
  mode = 'exterior'; floor = null; floorIdx = -1;
  currentRoom = selectedRoom = null; topHidden = [];
  setModeUI();
  transitionTo(new THREE.Vector3(25, 15, 36), 0, 0, 1300, 3, () => {
    controls.target.set(0, 9.5, 0);
  });
  // OrbitControls يستلم بعد الانتقال
  const fix = () => { if (!anim) { controls.target.set(0, 9.5, 0); camera.lookAt(controls.target); } };
  setTimeout(fix, 1350);
}
async function stepFloor(dir) {
  if (navBusy) return; navBusy = true;
  try { await stepFloorInner(dir); } finally { navBusy = false; }
}
async function stepFloorInner(dir) {
  const ni = floorIdx + dir;
  if (!floor || ni < 0 || ni >= FLOORS.length) return;
  const wasMode = mode, p = plan(), y0 = yaw, pi0 = pitch;
  try { await loadFloorGroup(ni); }
  catch (e) { if (e?.name !== 'AbortError') $('hint').textContent = 'حصلت مشكلة في تحميل الدور'; return; }
  if (wasMode === 'top') {
    mode = 'top'; setModeUI();
    const toPos = topCamPos();
    const m = new THREE.Matrix4().lookAt(toPos, new THREE.Vector3(0, floor.base, 0.1), new THREE.Vector3(0, 1, 0));
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromRotationMatrix(m), 'YXZ');
    transitionTo(toPos, e.y, e.x, 1100, 1);
  } else {
    mode = 'inside';
    const spot = nearestWalkable(floor, p.x, p.y) || { x: floor.entry.x, y: floor.entry.y };
    currentRoom = roomAt(floor, spot.x, spot.y);
    setModeUI();
    transitionTo(new THREE.Vector3(spot.x, floor.base + EYE, -spot.y), y0, pi0, 1100, 0.6);
  }
}

// ---------- المشي ----------
function walkTo(tx, ty, targetRoom = null) {
  if (mode !== 'inside' || !floor) return false;
  const p = plan();
  const path = findPath(floor, p.x, p.y, tx, ty);
  if (!path || path.length < 2) return false;
  const segs = []; let total = 0;
  for (let i = 1; i < path.length; i++) {
    const len = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    segs.push({ a: path[i - 1], b: path[i], len, from: total }); total += len;
  }
  walk = { path, segs, total, dist: 0, targetRoom, autoYaw: true };
  anim = null;
  return true;
}
function updateWalk(dt) {
  if (!walk) return;
  const speed = 1.75 * Math.min(1, 0.35 + Math.min(walk.dist, walk.total - walk.dist) / 0.9);
  walk.dist += speed * dt;
  if (walk.dist >= walk.total) {
    const end = walk.path[walk.path.length - 1];
    camera.position.set(end.x, floor.base + EYE, -end.y);
    const tr = walk.targetRoom; walk = null;
    if (tr) { // لف النظر لهدف الغرفة بعد الوصول
      const ty = yawFor(tr.look[0] - end.x, tr.look[1] - end.y);
      transitionTo(camera.position.clone(), ty, -0.04, 650, 0);
    }
    syncRoomFromPosition();
    return;
  }
  const seg = walk.segs.find(s => walk.dist <= s.from + s.len) || walk.segs[walk.segs.length - 1];
  const t = seg.len ? (walk.dist - seg.from) / seg.len : 0;
  const x = seg.a.x + (seg.b.x - seg.a.x) * t, y = seg.a.y + (seg.b.y - seg.a.y) * t;
  const bob = Math.sin(walk.dist * 5.2) * 0.014;
  camera.position.set(x, floor.base + EYE + bob, -y);
  if (walk.autoYaw && seg.len > 0.05) {
    const ty = yawFor(seg.b.x - seg.a.x, seg.b.y - seg.a.y);
    let dy = ty - yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    yaw += dy * Math.min(1, dt * 3.2);
    pitch += (-0.05 - pitch) * Math.min(1, dt * 2);
  }
  syncRoomFromPosition();
}
function syncRoomFromPosition() {
  if (!floor || mode !== 'inside') return;
  const p = plan();
  const r = roomAt(floor, p.x, p.y);
  if (r && r !== currentRoom) {
    currentRoom = r;
    updateCards(); markChips(); drawDims(r);
  }
}

// ---------- إدخال: سحب/ضغطة/قرص/عجلة/كيبورد ----------
const raycaster = new THREE.Raycaster();
function pointerNDC(e) {
  const r = renderer.domElement.getBoundingClientRect();
  return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}
function floorPointAt(e) {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointerNDC(e), camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(floor ? floor.base : 0));
  const pt = new THREE.Vector3();
  return raycaster.ray.intersectPlane(plane, pt) ? { x: pt.x, y: -pt.z } : null;
}
const pointers = new Map();
let downInfo = null, pinchDist = 0;
const el = renderer.domElement;
el.addEventListener('pointerdown', e => {
  el.setPointerCapture?.(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1)
    downInfo = { x: e.clientX, y: e.clientY, t: performance.now(), yaw, pitch, az: topCam.az, pol: topCam.pol, moved: 0 };
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    downInfo = null;
  }
});
el.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) {
    // إشارة بالماوس في المنظر العلوي: اختيار غرفة وعرض أبعادها
    if (mode === 'top' && floor && e.pointerType === 'mouse' && !anim) {
      const p = floorPointAt(e);
      const r = p && roomAt(floor, p.x, p.y);
      if (r && r !== selectedRoom) { selectedRoom = r; updateCards(); markChips(); drawDims(r); }
    }
    return;
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { // قرص زوم
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0 && mode === 'top') {
      topCam.r = Math.max(11, Math.min(38, topCam.r * pinchDist / d));
      if (!anim) { camera.position.copy(topCamPos()); camera.lookAt(0, floor.base, 0.1); }
    }
    pinchDist = d;
    return;
  }
  if (!downInfo || anim) return;
  const dx = e.clientX - downInfo.x, dy = e.clientY - downInfo.y;
  downInfo.moved = Math.max(downInfo.moved, Math.hypot(dx, dy));
  if (mode === 'inside') {
    yaw = downInfo.yaw - dx * 0.0042;
    pitch = Math.max(-1.12, Math.min(1.12, downInfo.pitch - dy * 0.0042));
    if (walk && downInfo.moved > 7) walk.autoYaw = false;
  } else if (mode === 'top') {
    topCam.az = Math.max(-1.25, Math.min(1.25, downInfo.az - dx * 0.005));
    topCam.pol = Math.max(0.1, Math.min(0.98, downInfo.pol - dy * 0.004));
    camera.position.copy(topCamPos());
    camera.lookAt(0, floor.base, 0.1);
  }
});
el.addEventListener('pointerup', e => {
  pointers.delete(e.pointerId);
  if (!downInfo) return;
  const isClick = downInfo.moved < 7 && performance.now() - downInfo.t < 1200;
  downInfo = null;
  if (!isClick || anim) return;
  if (mode === 'exterior') {
    if (!currentModel) return;
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointerNDC(e), camera);
    const hits = raycaster.intersectObjects(pickBoxes.filter(b => b.visible));
    if (hits.length) enterFloorTop(hits[0].object.userData.floor);
  } else if (mode === 'top' && floor) {
    const p = floorPointAt(e);
    const r = p && roomAt(floor, p.x, p.y);
    if (r) enterRoom(r);
  } else if (mode === 'inside' && floor) {
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointerNDC(e), camera);
    let target = null;
    if (floorGroup) {
      const hits = raycaster.intersectObject(floorGroup, true)
        .filter(h => h.object.visible && h.point.y < floor.base + floor.height - 0.15);
      if (hits.length) target = { x: hits[0].point.x, y: -hits[0].point.z };
    }
    if (!target) target = floorPointAt(e);
    if (target && Math.abs(target.x) < 8.6 && Math.abs(target.y) < 5.8) walkTo(target.x, target.y);
  }
});
el.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); downInfo = null; });
el.addEventListener('wheel', e => {
  if (mode === 'top' && floor) {
    e.preventDefault();
    topCam.r = Math.max(11, Math.min(38, topCam.r * (e.deltaY > 0 ? 1.09 : 0.92)));
    if (!anim) { camera.position.copy(topCamPos()); camera.lookAt(0, floor.base, 0.1); }
  } else if (mode === 'inside' && floor && !anim) {
    e.preventDefault(); walk = null;
    const step = e.deltaY > 0 ? -0.55 : 0.55;
    const p = plan();
    const fx = -Math.sin(yaw), fy = Math.cos(yaw);
    const tx = p.x + fx * step, ty = p.y + fy * step;
    if (walkablePoint(floor, tx, ty)) camera.position.set(tx, floor.base + EYE, -ty);
    syncRoomFromPosition();
  }
}, { passive: false });

const keys = new Set();
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && mode === 'inside') e.preventDefault();
  keys.add(e.key.toLowerCase());
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
function updateKeys(dt) {
  if (mode !== 'inside' || !floor || anim) return;
  const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const s = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  if (!f && !s) return;
  walk = null;
  const speed = (keys.has('shift') ? 3.6 : 2.1) * dt;
  const fx = -Math.sin(yaw), fy = Math.cos(yaw);       // أمامي في المخطط
  const rx = Math.cos(yaw), ry = Math.sin(yaw);        // يمين في المخطط
  const p = plan();
  const mx = (fx * f + rx * s) * speed, my = (fy * f + ry * s) * speed;
  let nx = p.x, ny = p.y;
  if (walkablePoint(floor, p.x + mx, p.y)) nx = p.x + mx;
  if (walkablePoint(floor, nx, p.y + my)) ny = p.y + my;
  camera.position.set(nx, floor.base + EYE, -ny);
  syncRoomFromPosition();
}

// ---------- واجهة ----------
function removeEnterBtn() { $('enterBtn')?.remove(); }
FLOORS.forEach((f, i) => {
  const b = document.createElement('button');
  b.textContent = f.short; b.title = f.name;
  b.onclick = () => enterFloorTop(i);
  $('floorBar').appendChild(b);
});
$('enterBtn').onclick = showExterior;
$('backBtn').onclick = showExterior;
$('topBtn').onclick = showTop;
$('startBtn').onclick = startTour;
$('upBtn').onclick = () => stepFloor(1);
$('downBtn').onclick = () => stepFloor(-1);
$('dimBtn').onclick = e => {
  showDims = !showDims; dimsExplicit = true;
  e.target.textContent = showDims ? '📐 إخفاء الأبعاد' : '📐 إظهار الأبعاد';
  drawDims(mode === 'top' ? selectedRoom : currentRoom);
};
$('shareBtn').onclick = async () => {
  const data = { title: document.title, text: 'عمارة يمنى محمد — ادخل دور دور وشوف كل حتة في الشقة 3D', url: location.href };
  if (navigator.share) { try { await navigator.share(data); } catch (e) { /* إلغاء */ } }
  else $('copyBtn').click();
};
$('copyBtn').onclick = async e => {
  try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'اتنسخ ✓'; }
  catch (err) { e.target.textContent = location.href; }
  setTimeout(() => e.target.textContent = 'انسخ اللينك', 2200);
};
const IMAGES = [
  ['01-exterior-day', 'الواجهة بالنهار'], ['02-exterior-night', 'الواجهة بالليل'], ['03-dollhouse-cutaway', 'العمارة كلها من جوه'],
  ['04-ground-booths', 'الدور الأرضي: 3 بوثات معارض'], ['05-floor1-beige-apartment', 'الدور الأول: الشقة البيج'],
  ['06-floor2-sage-villa-reception', 'الدور التاني: استقبال أخضر'], ['07-floor3-sculptural-duplex', 'الدور التالت: دوبلكس'],
  ['08-floor4-calm-master', 'الدور الرابع: ماستر هادي'], ['09-floor5-dark-master', 'الدور الخامس: ماستر غامق'], ['10-roof-terrace', 'الروف']];
$('gallery').innerHTML = IMAGES.map(([f, c]) =>
  `<figure><img loading="lazy" width="1280" height="720" src="images/${f}.webp" alt="${c}"><figcaption>${c}</figcaption></figure>`).join('');
if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
  navigator.serviceWorker.register('sw.js').catch(() => {});

function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? 74 : 58;
  camera.updateProjectionMatrix();
  applyFxSize();
}
addEventListener('resize', resize); resize();

// ---------- حلقة الرسم ----------
const clock = new THREE.Clock();
function tick(dtOverride = null, skipRender = false) {
  // أثناء تحميل موديل: إيقاف الرسم مؤقتًا عشان التحميل وفك الضغط ما يتخنقوش
  if (loadingCount > 0 && !skipRender) return;
  const dt = dtOverride ?? Math.min(clock.getDelta(), 0.05);
  if (anim) {
    const t = Math.min((performance.now() - anim.t0) / anim.dur, 1);
    const e = t * t * (3 - 2 * t);
    camera.position.lerpVectors(anim.fromPos, anim.toPos, e);
    if (anim.arc) camera.position.y += Math.sin(t * Math.PI) * anim.arc;
    camera.quaternion.slerpQuaternions(anim.fromQuat, anim.toQuat, e);
    if (t >= 1) {
      const eu = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      yaw = eu.y; pitch = eu.x;
      const done = anim.onDone; anim = null;
      if (mode === 'inside') syncRoomFromPosition();
      done?.();
    }
  } else if (mode === 'inside') {
    updateWalk(dt); updateKeys(dt);
    // z=0 صراحة: بعد انتقال من العلوي قد يتبقى roll قريب من 180° في دوران
    // الكاميرا (استخراج Euler بترتيب مختلف) فينقلب المشهد عند دخول غرفة
    // اتجاه نظرها أكبر من 90° (زي الحمام).
    camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0);
  } else if (mode === 'exterior') {
    controls.update();
  }
  updateLivingFx(clock.elapsedTime, mode === 'inside' && floor?.id === 'floor1');
  if (!skipRender) {
    renderer.info.reset();
    // قبل تحميل أي موديل (شاشة الدخول) الرسم المباشر أرخص ولا مؤثرات تظهر
    if (fxEnabled() && currentModel) {
      ensureComposer();
      // عمق الميدان داخل الشقة فقط: في العلوي/الخارجي يطمس كروت الأبعاد والعمارة
      bokehPass.enabled = fxDof && mode === 'inside';
      if (bokehPass.enabled) bokehPass.uniforms['focus'].value = DOF.focus;
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }
}
renderer.setAnimationLoop(tick);

// خطافات اختبار QA (لا تؤثر على الزائر)
window.__qa = {
  renderer, scene, camera, sun, tick,
  get mode() { return mode; },
  get floor() { return floor?.id ?? null; },
  get room() { return (mode === 'top' ? selectedRoom : currentRoom)?.id ?? null; },
  get pos() { const p = plan(); return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), h: +(camera.position.y - (floor?.base ?? 0)).toFixed(2) }; },
  get yaw() { return yaw; }, get pitch() { return pitch; },
  get walking() { return !!walk; },
  get pointers() { return pointers.size; },
  get animating() { return !!anim; },
  enterFloorTop, startTour, showTop, showExterior, stepFloor,
  enterRoomById(id) { const r = floor?.rooms.find(r => r.id === id); if (r) enterRoom(r); return !!r; },
  walkToPlan(x, y) { return walkTo(x, y); },
  pathTo(x, y) { const p = plan(); return findPath(floor, p.x, p.y, x, y); },
  setView(x, y, yawDeg, pitchDeg = 0) {
    walk = null; anim = null;
    camera.position.set(x, floor.base + EYE, -y);
    yaw = yawDeg * Math.PI / 180; pitch = pitchDeg * Math.PI / 180;
    syncRoomFromPosition();
  },
  cacheSize: () => cache.size,
  bakedLiving: () => !!bakedLiving,
  setFx, setDof, fxState,
  get fx() { return { composer, bloom: bloomPass, bokeh: bokehPass, grade: gradePass }; },
  stats() {
    let meshes = 0, lights = 0, sprites = 0, points = 0;
    scene.traverse(o => {
      if (o.isMesh && o.visible) meshes++;
      if (o.isLight) lights++;
      if (o.isSprite) sprites++;
      if (o.isPoints) points += o.geometry.attributes.position.count;
    });
    return { meshes, lights, sprites, dustPoints: points, fxVisible: livingFxVisible(),
      postFx: fxState(),
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  },
  debugPoint(clientX, clientY) { const p = floorPointAt({ clientX, clientY }); return { p, room: p && floor ? roomAt(floor, p.x, p.y)?.id : null }; },
};

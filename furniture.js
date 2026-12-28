// ============================================================================
// الأثاث والخامات الإجرائية — هنا تعدّل شكل العفش والخامات والإضاءة الدافية.
// المرجع الحاكم: صورة الكولاج (كنبة بني دافي، مكتبة خشب مضيئة، سجادة فاتحة،
// ترابيزة حجر بيضاوية، كتان بيج، خشب متوسط، حجر بيج في الحمام).
// الخامات الصورية من Poly Haven (CC0) في textures/ — انظر README للمصادر.
// الإحداثيات: x يمين، y للخلف (زي Blender)، وتتحول هنا إلى Three.js ‏(x, z=-y).
// ============================================================================
import * as THREE from 'three';

const texLoader = new THREE.TextureLoader();
const texCache = new Map();
function tex(name, repeat = 1, srgb = true) {
  const key = name + '|' + repeat;
  if (texCache.has(key)) return texCache.get(key);
  const t = texLoader.load('textures/' + name);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
// ---------- خرائط Roughness إجرائية (تقنية الريل: حتة تلمع وحتة لأ) ----------
// الخريطة مضاعِف لقيمة roughness الأساسية: قيم رمادية 0.5..1.0، فالأماكن
// الغامقة أنعم وألمع (تآكل/لمعة حجر) والفاتحة أخشن ومطفية، بدل قيمة ثابتة.
const roughCache = new Map();
function roughTexture(kind) {
  if (roughCache.has(kind)) return roughCache.get(kind);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  let seed = { stone: 311, wood: 717, floor: 919, fabric: 131 }[kind] || 41;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gray = v => `rgb(${v | 0},${v | 0},${v | 0})`;
  ctx.fillStyle = gray(kind === 'fabric' ? 238 : 218); ctx.fillRect(0, 0, 256, 256);
  if (kind === 'stone') { // بقع مصقولة لامعة + حفر خشنة
    for (let i = 0; i < 46; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 18 + rnd() * 58;
      const gr = ctx.createRadialGradient(x, y, 2, x, y, r);
      const v = rnd() < 0.6 ? 128 + rnd() * 40 : 240; // غامق=ألمع
      gr.addColorStop(0, `rgba(${v | 0},${v | 0},${v | 0},0.55)`);
      gr.addColorStop(1, 'rgba(218,218,218,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
    }
    for (let i = 0; i < 1500; i++) { ctx.fillStyle = gray(235 + rnd() * 20); ctx.fillRect(rnd() * 256, rnd() * 256, 2.4, 1.4); }
  } else if (kind === 'wood' || kind === 'floor') { // خطوط عروق بلمعة متفاوتة
    for (let y = 0; y < 256; y += 2) {
      const v = 150 + Math.sin(y * 0.55) * 34 + Math.sin(y * 0.13 + 2) * 30 + rnd() * 26;
      ctx.fillStyle = gray(Math.max(128, Math.min(248, v))); ctx.fillRect(0, y, 256, 2);
    }
    if (kind === 'floor') for (let i = 0; i < 26; i++) { // بقع مشي مصقولة
      const x = rnd() * 256, y = rnd() * 256, r = 22 + rnd() * 52;
      const gr = ctx.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, 'rgba(122,122,122,0.5)'); gr.addColorStop(1, 'rgba(200,200,200,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
    }
  } else { // fabric: تفاوت خفيف بس، القماش ما بيلمعش
    for (let i = 0; i < 9000; i++) { ctx.fillStyle = gray(205 + rnd() * 50); ctx.fillRect(rnd() * 256, rnd() * 256, 2.6, 1.3); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  roughCache.set(kind, t);
  return t;
}
function roughMap(kind, repX, repY = repX) {
  const t = roughTexture(kind).clone();
  t.repeat.set(repX, repY); t.needsUpdate = true;
  return t;
}
// خامة PBR من زوج diffuse+normal مع تلوين (tint) فوق الصورة + roughness map
function pbr(diff, nor, color, repeat = 1, rough = 0.92, normalScale = 0.7) {
  const kind = /stone/.test(diff) ? 'stone' : /floorwood/.test(diff) ? 'floor'
    : /oak|walnut/.test(diff) ? 'wood' : /fabric|linen/.test(diff) ? 'fabric' : null;
  return new THREE.MeshStandardMaterial({
    map: tex(diff, repeat), normalMap: tex(nor, repeat, false),
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: kind ? roughMap(kind, repeat) : null,
    color, roughness: rough, metalness: 0, envMapIntensity: 0.32,
  });
}
const matCache = new Map();
function cached(key, make) { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); }
export const MAT = {
  get sofaBrown() { return cached('sofaBrown', () => pbr('fabric-diff.jpg', 'fabric-nor.jpg', 0x7d4f30, 3, 0.96, 1.0)); },
  get sofaTaupe() { return cached('sofaTaupe', () => pbr('fabric-diff.jpg', 'fabric-nor.jpg', 0xc09a76, 3, 0.96, 1.0)); },
  get linenCream() { return cached('linenCream', () => pbr('linen-diff.jpg', 'linen-nor.jpg', 0xf2e7d3, 2, 0.95, 0.8)); },
  get linenBeige() { return cached('linenBeige', () => pbr('linen-diff.jpg', 'linen-nor.jpg', 0xcbb28e, 2, 0.95, 0.8)); },
  get rugLight() { return cached('rugLight', () => pbr('linen-diff.jpg', 'linen-nor.jpg', 0xf5e3c0, 6, 1.0, 1.1)); },
  get oak() { return cached('oak', () => pbr('oak-diff.jpg', 'oak-nor.jpg', 0x9a7a58, 1, 0.78, 0.62)); },
  get oakLight() { return cached('oakLight', () => pbr('oak-diff.jpg', 'oak-nor.jpg', 0xd8b58c, 1, 0.75, 0.4)); },
  get walnut() { return cached('walnut', () => pbr('walnut-diff.jpg', 'walnut-nor.jpg', 0x9a7350, 1, 0.76, 0.62)); },
  get stone() { return cached('stone', () => pbr('stone-diff.jpg', 'stone-nor.jpg', 0xe9dcc4, 1, 0.5, 0.5)); },
  get stoneWall() { return cached('stoneWall', () => pbr('stone-diff.jpg', 'stone-nor.jpg', 0xe3d3b8, 2, 0.55, 0.4)); },
  get plaster() { return cached('plaster', () => pbr('plaster-diff.jpg', 'plaster-nor.jpg', 0xf3ead9, 2, 0.96, 0.35)); },
  get floorWood() { return cached('floorWood', () => pbr('floorwood-diff.jpg', 'floorwood-nor.jpg', 0xcfa87c, 4, 0.68, 0.4)); },
  bronze: new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.35, metalness: 0.85 }),
  blackMetal: new THREE.MeshStandardMaterial({ color: 0x2b2723, roughness: 0.45, metalness: 0.7 }),
  ceramic: new THREE.MeshStandardMaterial({ color: 0xf7f2e7, roughness: 0.25, metalness: 0 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xdfe8e6, roughness: 0.06, metalness: 0.95 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xcfe0dc, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
  ledWarm: new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc37a, emissiveIntensity: 3.2, roughness: 0.6 }),
  shadeWarm: new THREE.MeshStandardMaterial({ color: 0xf6e8cf, emissive: 0xffd9a0, emissiveIntensity: 1.2, roughness: 0.9, side: THREE.DoubleSide }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x5d7a4a, roughness: 0.9 }),
  wallCap: new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.8 }),
};

// ---------- أدوات بناء بسيطة بإحداثيات المخطط ----------
const V = (x, y, base, h = 0) => new THREE.Vector3(x, base + h, -y);
function box(g, x1, x2, y1, y2, base, h0, h1, mat, name = '') {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x2 - x1), h1 - h0, Math.abs(y2 - y1)), mat);
  m.position.set((x1 + x2) / 2, base + (h0 + h1) / 2, -(y1 + y2) / 2);
  m.castShadow = true; m.receiveShadow = true; m.name = name;
  g.add(m); return m;
}
function cyl(g, x, y, base, h0, h1, r, mat, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h1 - h0, seg), mat);
  m.position.set(x, base + (h0 + h1) / 2, -y);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m); return m;
}
// ---------- Bevel: صندوق بحواف مدوّرة (تقنية الريل) ----------
// إسقاط رؤوس صندوق مقسّم على صندوق داخلي + نصف قطر: الحافة تلقط لمعة
// بدل خط حاد. عدد التقسيمات محدود عشان أداء الموبايل.
function roundedBoxGeometry(w, h, d, r) {
  r = Math.min(r, Math.min(w, h, d) / 2 - 0.001);
  const seg = v => Math.max(2, Math.min(8, Math.round(v / 0.09)));
  const geo = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  const pos = geo.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3();
  const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    q.set(Math.max(-bx, Math.min(bx, v.x)), Math.max(-by, Math.min(by, v.y)), Math.max(-bz, Math.min(bz, v.z)));
    const dir = v.clone().sub(q);
    if (dir.lengthSq() > 1e-9) v.copy(q).addScaledVector(dir.normalize(), r);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
function bevelBox(g, x1, x2, y1, y2, base, h0, h1, mat, r = 0.012, name = '') {
  const m = new THREE.Mesh(roundedBoxGeometry(Math.abs(x2 - x1), h1 - h0, Math.abs(y2 - y1), r), mat);
  m.position.set((x1 + x2) / 2, base + (h0 + h1) / 2, -(y1 + y2) / 2);
  m.castShadow = true; m.receiveShadow = true; m.name = name;
  g.add(m); return m;
}
// هالة توهج ناعمة (بديل Bloom الآمن: sprite إضافي خفيف حوالين مصدر مضيء)
let haloTex = null;
function halo(g, x, yPlan, base, h, sx, sy, opacity = 0.3, color = 0xffd9a0) {
  if (!haloTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const gr = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,240,214,1)'); gr.addColorStop(0.35, 'rgba(255,220,170,0.42)');
    gr.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
    haloTex = new THREE.CanvasTexture(c);
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true,
    opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.position.set(x, base + h, -yPlan); sp.scale.set(sx, sy, 1); sp.renderOrder = 6;
  g.add(sp); return sp;
}
// ظل تلامس ناعم تحت قطعة أثاث
let shadowTex = null;
function contactShadow(g, x1, x2, y1, y2, base, opacity = 0.34) {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const gr = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    gr.addColorStop(0, 'rgba(40,28,16,0.85)'); gr.addColorStop(0.72, 'rgba(40,28,16,0.38)'); gr.addColorStop(1, 'rgba(40,28,16,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry((x2 - x1) * 1.14, (y2 - y1) * 1.14),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set((x1 + x2) / 2, base + 0.012, -(y1 + y2) / 2);
  m.renderOrder = 2; g.add(m); return m;
}
// وسادة بخياطة باينة: نسيج مرسوم + خط غرز متقطع حوالين الحافة + بيبينج
let cushionTex = null;
function cushionTexture() {
  if (cushionTex) return cushionTex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e9dcc4'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { // نسيج كتان
    ctx.fillStyle = `rgba(${120 + Math.random() * 90 | 0},${95 + Math.random() * 70 | 0},${60 + Math.random() * 45 | 0},0.16)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3.2, 1.4);
  }
  ctx.strokeStyle = 'rgba(122,84,50,0.95)'; ctx.lineWidth = 5; ctx.setLineDash([16, 11]);
  ctx.strokeRect(42, 42, 428, 428); // خط الخياطة
  ctx.setLineDash([]);
  // تظليل ناعم عند الحواف (انحناء القماش حوالين الخياطة) + إضاءة خفيفة في المنتصف المنتفخ
  const vg = ctx.createRadialGradient(256, 256, 120, 256, 256, 360);
  vg.addColorStop(0, 'rgba(255,250,238,0.20)');
  vg.addColorStop(0.72, 'rgba(120,88,55,0.05)');
  vg.addColorStop(1, 'rgba(96,66,38,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, 512, 512);
  cushionTex = new THREE.CanvasTexture(c);
  cushionTex.colorSpace = THREE.SRGBColorSpace; cushionTex.anisotropy = 8;
  return cushionTex;
}
// هندسة وسادة منتفخة: صندوق مقسّم يُدوَّر من الزوايا ويُنتفخ من المنتصف
// (الوجهان يبرزان، والحواف تنكمش) بدل صندوق مسطح حاد الحواف.
function cushionGeometry(w, d, thick) {
  const geo = new THREE.BoxGeometry(w, d, thick, 28, 28, 10);
  const pos = geo.attributes.position;
  const hw = w / 2, hd = d / 2, ht = thick / 2;
  const corner = Math.min(hw, hd) * 0.52;          // نصف قطر تدوير الزوايا
  const bulge = Math.min(0.07, thick * 0.45);      // مقدار انتفاخ المنتصف
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / hw, ny = v.y / hd, nz = v.z / ht;
    // تدوير زوايا المحيط (x,y) حوالين مستطيل مدوّر
    const cx = Math.max(-(hw - corner), Math.min(hw - corner, v.x));
    const cy = Math.max(-(hd - corner), Math.min(hd - corner, v.y));
    let dx = v.x - cx, dy = v.y - cy;
    const dl = Math.hypot(dx, dy);
    if (dl > corner) { dx *= corner / dl; dy *= corner / dl; v.x = cx + dx; v.y = cy + dy; }
    // انتفاخ الوجهين: أقصى بروز في المنتصف ويتلاشى عند الحواف
    const profile = Math.pow(Math.max(0, Math.cos(nx * Math.PI / 2)), 0.5) *
                    Math.pow(Math.max(0, Math.cos(ny * Math.PI / 2)), 0.5);
    // انكماش خفيف للمحيط قرب الوجهين (حافة لينة مش حادة) + تموّج قماش بسيط
    const pinch = 1 - 0.09 * Math.pow(Math.abs(nz), 3);
    v.x *= pinch; v.y *= pinch;
    v.z += nz * bulge * profile + Math.sign(nz) * 0.0035 * Math.sin(nx * 8.5 + ny * 5.0) * profile * Math.abs(nz);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return { geo, bulge };
}
function cushion(g, x, y, base, h, w, d, thick, color, rotY = 0, tiltX = 0) {
  const tint = new THREE.Color(color).multiplyScalar(0.9);
  const face = new THREE.MeshStandardMaterial({ map: cushionTexture(), color: tint, roughness: 0.96,
    normalMap: tex('linen-nor.jpg', 2, false), normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.25 });
  const side = new THREE.MeshStandardMaterial({ color: tint.clone().multiplyScalar(0.94), roughness: 0.96,
    normalMap: tex('linen-nor.jpg', 2, false), normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.25 });
  const { geo, bulge } = cushionGeometry(w, d, thick);
  const m = new THREE.Mesh(geo, [side, side, side, side, face, face]);
  // ميل طبيعي بسيط مختلف من وسادة لأخرى (حتمي من الموضع)
  const roll = Math.sin(x * 12.9898 + y * 4.7) * 0.035;
  m.position.set(x, base + h, -y); m.rotation.set(tiltX, rotY, roll);
  m.castShadow = true; m.receiveShadow = true; g.add(m);
  // بيبينج حوالين الحافة الأمامية، ماشي مع سطح الانتفاخ عند محيطه
  const pts = [];
  const hw = w / 2 - 0.035, hd = d / 2 - 0.035, cr = Math.min(hw, hd) * 0.45;
  for (const [cx, cy, a0] of [[hw - cr, hd - cr, 0], [-hw + cr, hd - cr, 90], [-hw + cr, -hd + cr, 180], [hw - cr, -hd + cr, 270]])
    for (let i = 0; i <= 8; i++) {
      const a = (a0 + i / 8 * 90) * Math.PI / 180;
      const px = cx + Math.cos(a) * cr, py = cy + Math.sin(a) * cr;
      const profile = Math.pow(Math.max(0, Math.cos(px / (w / 2) * Math.PI / 2)), 0.5) *
                      Math.pow(Math.max(0, Math.cos(py / (d / 2) * Math.PI / 2)), 0.5);
      pts.push(new THREE.Vector3(px * 0.91, py * 0.91, thick / 2 + bulge * profile - 0.004));
    }
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 72, 0.008, 6, true),
    new THREE.MeshStandardMaterial({ color: 0x7d5c3d, roughness: 0.9 }));
  tube.position.copy(m.position); tube.rotation.copy(m.rotation); g.add(tube);
  return m;
}
// ---------- خامات إجرائية مقروءة من مكان الوقوف (صالة الدور الأول) ----------
// نسيج بوكليه بني: حلقات صغيرة فاتحة/غامقة فوق قاعدة بنية دافية، تُستخدم
// كخريطة لون وbump معًا فيبان النسيج من الباب ويزيد وضوحه عند الاقتراب.
let boucleTex = null;
function boucleTexture() {
  if (boucleTex) return boucleTex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6b3a1e'; ctx.fillRect(0, 0, 512, 512);
  let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 1.6 + rnd() * 2.6, t = rnd();
    ctx.strokeStyle = t < 0.42 ? 'rgba(184,112,62,0.82)' : t < 0.78 ? 'rgba(116,68,38,0.85)' : 'rgba(62,36,20,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r, rnd() * 6.28, rnd() * 3 + 2.2); ctx.stroke();
  }
  for (let i = 0; i < 5000; i++) { // خيوط أفتح متناثرة زي لقطة المرجع القريبة
    ctx.fillStyle = 'rgba(205,150,98,0.32)';
    ctx.fillRect(rnd() * 512, rnd() * 512, 2.6, 1.2);
  }
  boucleTex = new THREE.CanvasTexture(c);
  boucleTex.wrapS = boucleTex.wrapT = THREE.RepeatWrapping;
  boucleTex.colorSpace = THREE.SRGBColorSpace; boucleTex.anisotropy = 8;
  return boucleTex;
}
function boucleMat(repX, repY, tint = 0xffffff) {
  const map = boucleTexture().clone();
  map.repeat.set(repX, repY); map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.15,
    roughnessMap: roughMap('fabric', repX, repY),
    color: tint, roughness: 1.0, metalness: 0, envMapIntensity: 0.22 });
}
// سجادة منسوجة: صفوف حلقات بيج/تان بتباين واضح، مش سطح فاتح مغسول
let rugTex = null;
function rugTexture() {
  if (rugTex) return rugTex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a4875e'; ctx.fillRect(0, 0, 512, 512);
  let seed = 987; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cols = ['#c9ae82', '#b39468', '#93744c', '#d6bf97', '#7f623e'];
  for (let row = 0; row < 42; row++) {
    for (let col = 0; col < 42; col++) {
      const x = col * 12.2 + (row % 2) * 6 + rnd() * 3, y = row * 12.2 + rnd() * 3;
      ctx.strokeStyle = cols[(rnd() * cols.length) | 0];
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(x, y, 4.6 + rnd() * 1.8, 0.2, 5.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(110,84,54,0.45)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y + 2.4, 4.2, 0.4, 2.8); ctx.stroke();
    }
  }
  rugTex = new THREE.CanvasTexture(c);
  rugTex.wrapS = rugTex.wrapT = THREE.RepeatWrapping;
  rugTex.colorSpace = THREE.SRGBColorSpace; rugTex.anisotropy = 8;
  return rugTex;
}
// ترافرتين: قاعدة حجر بيج بعروق أفقية مموّجة وحفر صغيرة
let travTex = null;
function travertineTexture() {
  if (travTex) return travTex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c6a87f'; ctx.fillRect(0, 0, 512, 512);
  let seed = 555; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) { // عروق مموّجة
    const y0 = rnd() * 512, amp = 2 + rnd() * 7, dark = rnd() < 0.55;
    ctx.strokeStyle = dark ? `rgba(146,112,74,${0.16 + rnd() * 0.22})` : `rgba(240,226,198,${0.2 + rnd() * 0.25})`;
    ctx.lineWidth = 0.8 + rnd() * 2.6;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const y = y0 + Math.sin(x / 70 + i) * amp + Math.sin(x / 23 + i * 2) * 1.6;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 2600; i++) { // حفر الترافرتين
    ctx.fillStyle = `rgba(120,92,60,${0.12 + rnd() * 0.3})`;
    ctx.beginPath(); ctx.ellipse(rnd() * 512, rnd() * 512, 1 + rnd() * 3.4, 0.7 + rnd() * 1.4, rnd() * 0.6, 0, 6.29); ctx.fill();
  }
  travTex = new THREE.CanvasTexture(c);
  travTex.wrapS = travTex.wrapT = THREE.RepeatWrapping;
  travTex.colorSpace = THREE.SRGBColorSpace; travTex.anisotropy = 8;
  return travTex;
}
function travertineMat(rep = 1) {
  const map = travertineTexture().clone();
  map.repeat.set(rep, rep); map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.34,
    roughnessMap: roughMap('stone', rep),
    roughness: 0.62, metalness: 0, envMapIntensity: 0.5 });
}
// قطعة تنجيد منتفخة عامة: w×d في المستوى الأفقي وسمك thick، أو واقفة لو upright
function puff(g, cx, cy, base, hCenter, w, d, thick, mat, { rotY = 0, tiltX = 0, upright = false } = {}) {
  const { geo } = cushionGeometry(w, d, thick);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(cx, base + hCenter, -cy);
  if (upright) m.rotation.set(tiltX, rotY, 0);
  else m.rotation.order = 'YXZ', m.rotation.set(-Math.PI / 2 + tiltX, rotY, 0);
  m.castShadow = true; m.receiveShadow = true; g.add(m);
  return m;
}
// بيبينج حوالين محيط وسادة أفقية عند ارتفاع h (ماشي مع حافتها المدوّرة)
function pipingPlan(g, cx, cy, base, h, w, d, mat, rotY = 0) {
  const hw = w / 2 - 0.03, hd = d / 2 - 0.03, cr = Math.min(hw, hd) * 0.42, pts = [];
  for (const [px, py, a0] of [[hw - cr, hd - cr, 0], [-hw + cr, hd - cr, 90], [-hw + cr, -hd + cr, 180], [hw - cr, -hd + cr, 270]])
    for (let i = 0; i <= 7; i++) {
      const a = (a0 + i / 7 * 90) * Math.PI / 180;
      pts.push(new THREE.Vector3(px + Math.cos(a) * cr, 0, -(py + Math.sin(a) * cr)));
    }
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.009, 6, true), mat);
  tube.position.set(cx, base + h, -cy); tube.rotation.y = rotY; g.add(tube);
  return tube;
}
function throwBlanket(g, x1, x2, y, base, h, color) {
  const m = box(g, x1, x2, y - 0.34, y + 0.34, base, h, h + 0.035,
    pbr('fabric-diff.jpg', 'fabric-nor.jpg', color, 3, 1, 1));
  box(g, x1, x2, y - 0.37, y - 0.33, base, h - 0.36, h + 0.02,
    pbr('fabric-diff.jpg', 'fabric-nor.jpg', color, 3, 1, 1)); // طرف متدلّي
  return m;
}
function tableLamp(g, x, y, base, tableH) {
  cyl(g, x, y, base, tableH, tableH + 0.03, 0.09, MAT.bronze);
  cyl(g, x, y, base, tableH, tableH + 0.34, 0.016, MAT.bronze);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.2, 24, 1, true), MAT.shadeWarm);
  shade.position.set(x, base + tableH + 0.42, -y); g.add(shade);

}
function vasePlant(g, x, y, base, h, s = 1) {
  cyl(g, x, y, base, h, h + 0.24 * s, 0.085 * s, pbr('stone-diff.jpg', 'stone-nor.jpg', 0xd9c6a4, 1, 0.6, 0.3));
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, lean = 0.16 + (i % 3) * 0.07;
    const top = V(x + Math.cos(a) * lean * s, y + Math.sin(a) * lean * s, base, h + (0.55 + (i % 3) * 0.1) * s);
    const curve = new THREE.CatmullRomCurve3([V(x, y, base, h + 0.2 * s),
      V(x + Math.cos(a) * lean * 0.4 * s, y + Math.sin(a) * lean * 0.4 * s, base, h + 0.42 * s), top]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.008 * s, 5),
      new THREE.MeshStandardMaterial({ color: 0x6a7a52, roughness: 0.9 })));
    for (let j = 0; j < 4; j++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.045 * s, 8, 6), MAT.leaf);
      const t = 0.55 + j * 0.14, p = curve.getPoint(t);
      leaf.position.copy(p); leaf.scale.set(1, 0.45, 1.7); leaf.rotation.y = a;
      g.add(leaf);
    }
  }
}

// ---------- الحوائط الداخلية والأبواب (من data.js) ----------
export function buildWalls(floor) {
  const g = new THREE.Group(); g.name = 'partition-walls';
  if (floor.id === 'ground') return g; // أجنحة البوثات موجودة في الموديل أصلًا
  const base = floor.base, H = floor.height - 0.04, T = 0.12;
  for (const w of floor.walls) {
    const horiz = Math.abs(w.y2 - w.y1) < 0.01;
    const a0 = horiz ? Math.min(w.x1, w.x2) : Math.min(w.y1, w.y2);
    const a1 = horiz ? Math.max(w.x1, w.x2) : Math.max(w.y1, w.y2);
    const fixed = horiz ? w.y1 : w.x1;
    const gaps = (w.doors || []).map(d => [d.at - d.width / 2, d.at + d.width / 2]).sort((p, q) => p[0] - q[0]);
    const segs = []; let cur = a0;
    for (const [g0, g1] of gaps) { if (g0 > cur) segs.push([cur, g0]); cur = Math.max(cur, g1); }
    if (cur < a1) segs.push([cur, a1]);
    const seg = (s0, s1, h0, h1, mat) => horiz
      ? box(g, s0, s1, fixed - T / 2, fixed + T / 2, base, h0, h1, mat, 'wall')
      : box(g, fixed - T / 2, fixed + T / 2, s0, s1, base, h0, h1, mat, 'wall');
    for (const [s0, s1] of segs) { seg(s0, s1, 0, H, MAT.plaster); seg(s0, s1, H - 0.05, H, MAT.wallCap); }
    for (const d of (w.doors || [])) {
      seg(d.at - d.width / 2, d.at + d.width / 2, 2.12, H, MAT.plaster); // عتبة فوق الباب
      // حلق خشب + ضلفة مفتوحة
      const leaf = new THREE.Group();
      const hingeAt = d.at - d.width / 2;
      leaf.position.copy(horiz ? V(hingeAt, fixed, base) : V(fixed, hingeAt, base));
      const panel = new THREE.Mesh(new THREE.BoxGeometry(d.width - 0.04, 2.08, 0.045), MAT.oak);
      panel.position.set((d.width - 0.04) / 2, 1.04, 0);
      panel.castShadow = true; panel.receiveShadow = true;
      const inset = new THREE.Mesh(new THREE.BoxGeometry(d.width - 0.3, 1.7, 0.055), MAT.walnut);
      inset.position.set((d.width - 0.04) / 2, 1.04, 0);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), MAT.bronze);
      knob.position.set(d.width - 0.14, 1.02, 0.06);
      leaf.add(panel, inset, knob);
      leaf.rotation.y = horiz ? -1.85 : -1.85 + Math.PI / 2;
      leaf.name = 'door-leaf';
      g.add(leaf);
      for (const side of [-1, 1]) {
        const at = d.at + side * d.width / 2;
        if (horiz) box(g, at - 0.035, at + 0.035, fixed - T / 2 - 0.02, fixed + T / 2 + 0.02, base, 0, 2.12, MAT.oak, 'door-frame');
        else box(g, fixed - T / 2 - 0.02, fixed + T / 2 + 0.02, at - 0.035, at + 0.035, base, 0, 2.12, MAT.oak, 'door-frame');
      }
    }
  }
  // باب الشقة على الواجهة الأمامية (ضلفة مفتوحة لجوه + حلق)
  if (['floor1', 'floor2', 'floor3', 'floor4', 'floor5'].includes(floor.id)) {
    const ex = floor.entry.x;
    box(g, ex - 0.55, ex - 0.47, -5.02, -4.9, base, 0, 2.16, MAT.oak, 'entry-frame');
    box(g, ex + 0.47, ex + 0.55, -5.02, -4.9, base, 0, 2.16, MAT.oak, 'entry-frame');
    box(g, ex - 0.55, ex + 0.55, -5.02, -4.9, base, 2.12, 2.2, MAT.oak, 'entry-frame');
    const leaf = new THREE.Group(); leaf.position.copy(V(ex - 0.47, -4.96, base));
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.1, 0.05), MAT.walnut);
    panel.position.set(0.45, 1.05, 0); panel.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.037, 12, 10), MAT.bronze);
    knob.position.set(0.8, 1.02, -0.07);
    leaf.add(panel, knob); leaf.rotation.y = 2.55; leaf.name = 'entry-door';
    g.add(leaf);
  }
  return g;
}

// ---------- إعادة خامات موديل الدور حسب المرجع ----------
// هندسات مدمجة في موديل الدور الأول فيها أجزاء واقعة جوه الحمام الجديد:
// - نبات potted_plant_04: 4 نسخ مدمجة (ترابيزة قهوة/سفرة/مكتب أطفال/كونسول)،
//   ونسخة الكونسول عائمة في الحمام بعد إخفاء الكونسول.
// - BalconyRail0: جزء كروي بحلقة داخل حجم الحمام (يهيمن على لقطته).
// تُحذف مثلثات الأجزاء الشاذة وحدها وتبقى بقية كل هندسة كما هي.
function stripTrianglesInBox(o, box) {
  const geo = o.geometry;
  if (!geo.index) { o.visible = false; return; }
  o.updateWorldMatrix(true, false);
  const pos = geo.attributes.position, idx = geo.index.array, keep = [];
  const v = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(pos, idx[t + k]).applyMatrix4(o.matrixWorld);
      cx += v.x / 3; cy += v.y / 3; cz += v.z / 3;
    }
    const inside = cx >= box[0] && cx <= box[1] && cy >= box[2] && cy <= box[3] && cz >= box[4] && cz <= box[5];
    if (!inside) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  o.geometry = geo.clone();
  o.geometry.setIndex(keep);
  o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere();
}
// صندوق الحمام بإحداثيات Three.js [x1,x2,y1,y2,z1,z2] على ارتفاع الدور الأول
const BATH_BOX = [-7.85, -5.5, 3.55, 6.85, 2.5, 5.05];
export function applyMaterials(floorId, model) {
  const sofaMat = floorId === 'floor1' ? MAT.sofaBrown : MAT.sofaTaupe;
  model.traverse(o => {
    if (!o.isMesh) return;
    if (floorId === 'floor1' && o.name === 'F1CoffeePlant_potted_plant_04') stripTrianglesInBox(o, BATH_BOX);
    // سور البلكونة مكانه بره الواجهة (z>4.9)؛ أي مثلثات منه جوه الشقة شاذة
    if (floorId === 'floor1' && o.name === 'BalconyRail0')
      stripTrianglesInBox(o, [-7.85, 7.85, 3.55, 6.85, -4.85, 4.9]);
    // ستائر مدمجة: قطعة رمادية شاذة على حائط الصالة الشمال ورا الشيزلونج
    if (floorId === 'floor1' && (o.name === 'SheerV3_0' || o.name === 'CurtainRodV3_0'))
      stripTrianglesInBox(o, [-7.9, -7.5, 4.5, 6.4, -4.0, -2.2]);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const replaced = mats.map(m => {
      const n = (m.name || '') + ' ' + (o.name || '');
      if (/Sofa_01|sofa_03|Ottoman_01/i.test(n) && !/Bench/i.test(n)) return sofaMat;
      if (/ArmChair_01|modern_arm_chair/i.test(n)) return floorId === 'floor5' ? MAT.sofaTaupe : MAT.linenCream;
      if (/GreenChair/i.test(n)) return pbr('fabric-diff.jpg', 'fabric-nor.jpg', 0x93a884, 3, 0.96, 1);
      if (/dining_chair|Bar Chair/i.test(n)) return MAT.linenBeige;
      if (/RugSageCalm|RugSageEdge|RugGrey/i.test(n))
        return floorId === 'floor1' ? MAT.rugLight : pbr('linen-diff.jpg', 'linen-nor.jpg', floorId === 'floor5' ? 0x9a958c : 0xb9c2a4, 6, 1, 1.1);
      if (/CabinetWhite/i.test(n)) return MAT.oak;                       // مطبخ خشب متوسط
      if (/WoodLight|Shelf_01|WoodenTable|side_table|ClassicConsole|ClassicNightstand|modern_wooden_cabinet/i.test(n)) return MAT.oak;
      if (/WoodMid|WoodDark/i.test(n)) return MAT.walnut;
      if (/MarbleWhite/i.test(n)) return MAT.stone;                      // رخام/حجر فاتح
      if (/HeadboardFabric/i.test(n)) return MAT.walnut;                 // ظهر سرير خشب
      if (/GothicBed|Duvet|PillowIvory|LinenWhite/i.test(n)) return MAT.linenCream;
      if (/FloorWoodPlank|FloorWoodDark/i.test(n)) return MAT.floorWood;
      if (/WallBeige|WallWarmWhite/i.test(n)) return MAT.plaster;
      return m;
    });
    o.material = Array.isArray(o.material) ? replaced : replaced[0];
  });
}
// عقد تُخفى عند تجهيز الدور (استبدال/تعارض مع الحمام الجديد)
export const HIDE_NODES = {
  floor1: ['F1Coffee_modern_coffee_table_01', 'F1Console_ClassicConsole_01', 'ConsoleV3', 'ConsoleTopV3',
           // مجموعة جلوس الصالة القديمة: استُبدلت بكنبة تنجيد وكراسي وسجادة جديدة
           'F1Sofa_Sofa_01', 'F1SofaChaise_Ottoman_01', 'F1ChairL_ArmChair_01',
           'F1LivingRug', 'F1LivingRugInner', 'F1ChandelierGlobe',
           'F1HorsePaintingCanvas', 'F1HorsePaintingStroke', 'F1CurtainL', 'F1SheerL',
           'ArtCanvasV3_0', 'ArtShapeV3_0', 'ArtShape2V3_0',
           'PlantFrontLV3Pot', 'PlantFrontLV3Stem', 'PlantFrontLV3Leaves',
           'ConsolePlantV3Pot', 'ConsolePlantV3Stem', 'ConsolePlantV3Leaves',
           'F1ArchMirror', 'F1MirrorGlass', 'F1ConsolePlant_potted_plant_04'],
};
// عقد تُخفى في المنظر العلوي فقط (سقف وواجهة أمامية ونجف)
export const TOP_HIDE = /CoveCeiling|CoveDrop|CoveStrip|Chandelier|Pendant|FacadeWall|FacadeBand|Balcony|FacadeWin|FacadeSlats|FacadeWasher|Storefront|EntranceCanopy|EntranceDoor|GroundStoneLintel|RoofGlass|RoofRail|Pergola|StringBulb/i;

// ---------- إضافات كل دور ----------
function bookcaseLit(g, base) {
  // مكتبة خشب مضيئة بعرض الحائط الخلفي ورا القعدة كلها (زي الصورة:
  // الخشب ورا الكنبة، والبايات اليمين باينة كاملة جنبها)
  const x1 = -6.42, x2 = -0.82, yb = 4.8, yf = 4.46, H = 2.78;
  const walnutDark = pbr('walnut-diff.jpg', 'walnut-nor.jpg', 0x7d5836, 1, 0.78, 0.62);
  const ledSoft = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffbe78, emissiveIntensity: 1.9, roughness: 0.6 });
  bevelBox(g, x1, x1 + 0.05, yf, yb, base, 0, H, walnutDark, 0.014, 'bookcase');
  bevelBox(g, x2 - 0.05, x2, yf, yb, base, 0, H, walnutDark, 0.014, 'bookcase');
  box(g, x1, x2, yb - 0.04, yb, base, 0, H, walnutDark, 'bookcase-back');
  bevelBox(g, x1, x2, yf, yb, base, H - 0.05, H, walnutDark, 0.014, 'bookcase');
  // قوائم رأسية تقسم المكتبة بايات
  for (const vx of [-5.02, -3.62, -2.22]) bevelBox(g, vx, vx + 0.045, yf, yb, base, 0, H, walnutDark, 0.012, 'bookcase-upright');
  const shelfYs = [0.06, 0.62, 1.18, 1.74, 2.3];
  const bookCols = [0x7a5238, 0xcbb28e, 0x6d7256, 0xa37c46, 0x55463a, 0xdcc9a8, 0x83543a, 0x8f8574];
  shelfYs.forEach((sy, si) => {
    bevelBox(g, x1, x2, yf, yb, base, sy, sy + 0.04, walnutDark, 0.012, 'bookcase-shelf');
    if (sy < 2.2) box(g, x1 + 0.06, x2 - 0.06, yf + 0.01, yf + 0.035, base, sy + 0.52, sy + 0.545, ledSoft, 'bookcase-led');
    let x = x1 + 0.12;
    let seed = si * 7 + 3;
    while (x < x2 - 0.22) {
      seed = (seed * 37 + 11) % 97;
      if ([-5.02, -3.62, -2.22].some(v => x > v - 0.09 && x < v + 0.08)) { x += 0.15; continue; }
      if (seed % 5 === 0) { // Scatter حتمي: فازة/كومة كتب أفقية/نبات صغير في بعض الفراغات
        const kind = (seed + si) % 3;
        if (kind === 0) cyl(g, x + 0.09, yf + 0.17, base, sy + 0.04, sy + 0.27, 0.045,
          new THREE.MeshStandardMaterial({ color: 0xd9c6a4, roughness: 0.38, roughnessMap: roughMap('stone', 1) }), 18);
        else if (kind === 1) for (let k = 0; k < 3; k++)
          bevelBox(g, x + 0.01, x + 0.19, yf + 0.08, yf + 0.26, base, sy + 0.04 + k * 0.037, sy + 0.075 + k * 0.037,
            new THREE.MeshStandardMaterial({ color: bookCols[(seed + k) % bookCols.length], roughness: 0.88 }), 0.008, 'shelf-stack');
        else vasePlant(g, x + 0.09, yf + 0.17, base, sy + 0.04, 0.42);
        x += 0.2; continue;
      }
      const bw = 0.035 + (seed % 4) * 0.012, bh = 0.3 + (seed % 5) * 0.035;
      box(g, x, x + bw, yf + 0.07, yf + 0.27, base, sy + 0.04, sy + 0.04 + bh,
        new THREE.MeshStandardMaterial({ color: bookCols[seed % bookCols.length], roughness: 0.85 }), 'book');
      x += bw + 0.008;
    }
  });
  vasePlant(g, -1.05, 4.6, base, 1.78, 0.75);
  const p = new THREE.PointLight(0xffd2a0, 5, 5, 1.9);
  p.position.set(-1.6, base + 1.7, -4.0); g.add(p);
  // Area light بديل: RectAreaLightUniformsLib مش موجود في site/lib/addons،
  // فغسلة دافية واسعة بسبوت ناعم (penumbra=1، بلا ظل) من قدام المكتبة عليها
  const wash = new THREE.SpotLight(0xffc98c, 11, 9, 1.02, 1, 1.5);
  wash.position.set(-3.6, base + 2.55, -3.35);
  wash.target.position.set(-3.6, base + 1.15, -4.72);
  g.add(wash, wash.target);
  // هالات Bloom بديلة على صفوف الـLED (خفيفة، ما تخفيش الكتب)
  halo(g, -3.6, 4.3, base, 1.28, 4.6, 0.5, 0.1);
  halo(g, -3.6, 4.3, base, 1.84, 4.6, 0.5, 0.1);
  halo(g, -3.6, 4.3, base, 2.4, 4.6, 0.5, 0.08);
}
function stoneCoffeeTable(g, base) {
  // ترابيزة حجر بيضاوية بحافة واضحة وقاعدة حجر (زي لقطة الصورة القريبة)
  const cx = -4.3, cy = 1.92;
  const trav = travertineMat(1.6), travSide = travertineMat(2.4);
  const top = cyl(g, cx, cy, base, 0.345, 0.42, 0.66, trav, 56);
  top.scale.set(1.32, 1, 0.74); // سطح بيضاوي ~1.74×0.98م متناسب مع كنبة 3.7م
  const edge = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.02, 10, 72), travSide);
  edge.rotation.x = Math.PI / 2; edge.scale.set(1.32, 0.74, 1);
  edge.position.set(cx, base + 0.415, -cy); edge.castShadow = true; g.add(edge);
  const ped = cyl(g, cx, cy, base, 0.02, 0.345, 0.36, travSide, 44);
  ped.scale.set(1.28, 1, 0.78);
  bevelBox(g, cx - 0.62, cx - 0.3, cy - 0.14, cy + 0.14, base, 0.43, 0.475,
    new THREE.MeshStandardMaterial({ color: 0x6d7f5e, roughness: 0.85 }), 0.01, 'table-book');
  bevelBox(g, cx - 0.58, cx - 0.34, cy - 0.11, cy + 0.11, base, 0.475, 0.51,
    new THREE.MeshStandardMaterial({ color: 0xe8ddc9, roughness: 0.85 }), 0.01, 'table-book');
  // Scatter: مجلتين مائلين + طبق برونزي صغير (زي لقطة المرجع القريبة)
  for (const [mx, my, rot, col] of [[cx + 0.08, cy - 0.24, 0.32, 0xb98a5e], [cx + 0.1, cy - 0.23, 0.18, 0xe3d3b8]]) {
    const mag = new THREE.Mesh(roundedBoxGeometry(0.34, 0.014, 0.25, 0.006),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, roughnessMap: roughMap('fabric', 1) }));
    mag.position.set(mx, base + (col === 0xb98a5e ? 0.43 : 0.447), -my);
    mag.rotation.y = rot; mag.castShadow = true; mag.receiveShadow = true; mag.name = 'table-magazine';
    g.add(mag);
  }
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
    new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.34, metalness: 0.85, side: THREE.DoubleSide }));
  bowl.position.set(cx - 0.12, base + 0.5, -(cy + 0.24)); bowl.castShadow = true; bowl.name = 'table-bowl';
  g.add(bowl);
  vasePlant(g, cx + 0.42, cy + 0.05, base, 0.43, 0.85);
  contactShadow(g, cx - 0.9, cx + 0.9, cy - 0.55, cy + 0.55, base, 0.3);
}
function arcLamp(g, base) {
  const curve = new THREE.CatmullRomCurve3([
    V(-7.15, 2.6, base, 0.02), V(-7.15, 2.6, base, 1.75),
    V(-6.85, 2.55, base, 2.0), V(-6.3, 2.45, base, 2.02)]);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.02, 8), MAT.blackMetal);
  tube.castShadow = true; g.add(tube);
  cyl(g, -7.15, 2.6, base, 0, 0.04, 0.17, MAT.blackMetal);
  const shade = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), MAT.blackMetal);
  shade.position.set(-6.28, base + 1.98, -2.45); g.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), MAT.ledWarm);
  bulb.position.set(-6.28, base + 1.94, -2.45); g.add(bulb);
  halo(g, -6.28, 2.45, base, 1.92, 0.62, 0.62, 0.34); // هالة Bloom بديلة للمبة

}
function bathroom(g, base) {
  // حمام حجر بيج: دش زجاج، وحدة خشب بمراية وإضاءة جانبية، تواليت (زي الصورة)
  const x1 = -7.8, x2 = -5.55, y1 = -5, y2 = -2.55;
  box(g, x1, x2, y1, y2, base, 0.005, 0.03, MAT.stoneWall, 'bath-floor');
  box(g, x1, x1 + 0.05, y1, y2, base, 0, 2.5, MAT.stoneWall, 'bath-wall');
  box(g, x1, x2, y1, y1 + 0.05, base, 0, 2.5, MAT.stoneWall, 'bath-wall');
  box(g, x1, x2, y2 - 0.05, y2, base, 0, 2.5, MAT.stoneWall, 'bath-wall');
  // دش زجاج في الركن الأمامي
  box(g, -6.68, -6.65, -5, -3.88, base, 0.03, 2.15, MAT.glass, 'shower-glass');
  box(g, -7.8, -6.65, -3.9, -3.87, base, 0.03, 2.15, MAT.glass, 'shower-glass');
  cyl(g, -7.45, -4.75, base, 1.1, 2.12, 0.018, MAT.bronze);
  const head = cyl(g, -7.45, -4.55, base, 2.1, 2.14, 0.13, MAT.bronze, 28);
  box(g, -7.48, -7.42, -4.78, -4.32, base, 2.08, 2.12, MAT.bronze, 'shower-arm');
  box(g, -7.78, -7.55, -4.35, -3.95, base, 1.05, 1.5, MAT.stone, 'shower-niche');
  cyl(g, -7.66, -4.22, base, 1.1, 1.3, 0.035, MAT.blackMetal);
  cyl(g, -7.66, -4.05, base, 1.1, 1.26, 0.035, MAT.bronze);
  // تواليت
  box(g, -7.78, -7.42, -3.72, -3.12, base, 0.55, 0.92, MAT.ceramic, 'wc-tank');
  box(g, -7.8, -7.4, -3.74, -3.1, base, 0.92, 0.96, MAT.ceramic, 'wc-lid');
  cyl(g, -7.6, -3.42, base, 0.96, 0.985, 0.032, MAT.bronze, 16);
  const bowl = cyl(g, -7.28, -3.42, base, 0.06, 0.42, 0.21, MAT.ceramic, 28);
  bowl.scale.set(1.45, 1, 1);
  const seat = cyl(g, -7.28, -3.42, base, 0.42, 0.47, 0.22, MAT.ceramic, 28);
  seat.scale.set(1.45, 1, 1);
  // وحدة خشب على الحائط الأمامي جنب الدش + سطح حجر + حوض + مراية مواجهة
  // لباب الحمام وإضاءة جانبية (زي لقطة الحمام في الصورة المرجعية)
  box(g, -6.52, -5.62, -4.94, -4.42, base, 0.32, 0.82, MAT.oak, 'vanity');
  box(g, -6.56, -5.58, -4.98, -4.38, base, 0.82, 0.88, MAT.stone, 'vanity-top');
  box(g, -6.5, -5.64, -4.44, -4.42, base, 0.55, 0.565, MAT.walnut, 'vanity-gap');
  const basin = cyl(g, -6.07, -4.68, base, 0.8, 0.9, 0.19, MAT.ceramic, 28);
  basin.scale.set(1.25, 1, 1);
  cyl(g, -6.07, -4.88, base, 0.88, 1.12, 0.018, MAT.bronze);
  box(g, -6.1, -6.04, -4.9, -4.72, base, 1.1, 1.14, MAT.bronze, 'faucet-arm');
  box(g, -6.46, -5.68, -4.96, -4.93, base, 1.08, 2.16, MAT.bronze, 'mirror-frame');
  box(g, -6.42, -5.72, -4.95, -4.9, base, 1.12, 2.12, MAT.mirror, 'bath-mirror');
  for (const sx of [-6.54, -5.6]) {
    const s = cyl(g, sx, -4.9, base, 1.45, 1.85, 0.035, MAT.shadeWarm, 16);
    s.name = 'sconce';
  }
  vasePlant(g, -6.38, -4.7, base, 0.88, 0.55);
  const p = new THREE.PointLight(0xffe0b8, 6.5, 5, 1.9);
  p.position.set(-6.07, base + 1.85, 4.1); g.add(p);
  // سجادة صغيرة قدام الوحدة
  box(g, -6.45, -5.7, -4.35, -3.8, base, 0.03, 0.045, MAT.rugLight, 'bath-rug');
}

// ---------- كنبة تنجيد فعلية (بديلة الموديل الصندوقي) ----------
// كنبة L ببوكليه بني دافي: مقاعد سميكة منفصلة بحواف مدوّرة وبيبينج،
// وسائد ظهر مستقلة مائلة ومستقرة على بعضها، أذرع عريضة واطية، شيزلونج شمال.
function livingSofa(g, base) {
  const fabric = boucleMat(4.6, 4.6);
  const fabricSeat = boucleMat(3.8, 3.8);
  const pipe = new THREE.MeshStandardMaterial({ color: 0x5f3a20, roughness: 0.95, envMapIntensity: 0.2 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x3d2c1e, roughness: 0.7 });
  const x0 = -6.18, x1 = -2.42;          // عرض الكنبة الكلي 3.76م
  const yBack = 4.34, yFront = 3.28;     // عمق الجلوس
  // أرجل قصيرة غائرة + قاعدة
  for (const [lx, ly] of [[x0 + 0.14, yFront + 0.12], [x1 - 0.14, yFront + 0.12], [x0 + 0.14, yBack - 0.14], [x1 - 0.14, yBack - 0.14],
                          [x0 + 0.14, 2.42], [x0 + 1.0, 2.42]])
    cyl(g, lx, ly, base, 0, 0.09, 0.028, legMat, 10);
  bevelBox(g, x0 + 0.03, x1 - 0.03, yFront + 0.02, yBack, base, 0.07, 0.27, fabric, 0.035, 'sofa-base');
  bevelBox(g, x0 + 0.03, x0 + 1.12, 2.3, yFront + 0.04, base, 0.07, 0.27, fabric, 0.035, 'chaise-base');
  // هيكل الظهر ورا وسائد الظهر
  puff(g, (x0 + x1) / 2, yBack - 0.11, base, 0.56, x1 - x0 - 0.1, 0.62, 0.22, fabric, { upright: true, tiltX: -0.05 });
  // أذرع عريضة واطية بحواف مدوّرة (اليمين كامل، الشمال ورا الشيزلونج)
  puff(g, x1 - 0.15, (yFront + yBack) / 2, base, 0.47, yBack - yFront + 0.06, 0.42, 0.3, fabric, { upright: true, rotY: Math.PI / 2 });
  puff(g, x0 + 0.15, (yFront + yBack) / 2 + 0.08, base, 0.47, yBack - yFront - 0.1, 0.42, 0.3, fabric, { upright: true, rotY: Math.PI / 2 });
  // مقاعد منفصلة سميكة (0.24م) بفجوات ظل بينها وبيبينج على الحافة العليا
  const seatY = (yFront + 0.04 + yBack - 0.24) / 2, seatD = yBack - 0.24 - yFront - 0.04;
  const seats = [[-5.62, 0.96], [-4.42, 1.1], [-3.22, 1.1]];
  for (const [sx, sw] of seats) {
    puff(g, sx, seatY, base, 0.38, sw, seatD, 0.24, fabricSeat);
    pipingPlan(g, sx, seatY, base, 0.485, sw - 0.02, seatD - 0.02, pipe);
  }
  // مقعد الشيزلونج الممتد لقدام
  puff(g, x0 + 0.57, 2.82, base, 0.38, 1.06, 0.98, 0.24, fabricSeat);
  pipingPlan(g, x0 + 0.57, 2.82, base, 0.485, 1.04, 0.96, pipe);
  // وسائد ظهر مستقلة: ميل وارتفاع غير متطابقين تمامًا، مستقرة على المقاعد
  const backs = [[-5.6, 0.92, 0.72, -0.13], [-4.42, 1.06, 0.745, -0.1], [-3.24, 1.06, 0.72, -0.14]];
  for (const [bx, bw, bh, tilt] of backs)
    puff(g, bx, yBack - 0.34, base, bh, bw, 0.56, 0.24, fabric, { upright: true, tiltX: tilt });
  contactShadow(g, x0 - 0.05, x1 + 0.05, 2.2, yBack + 0.08, base, 0.42);
}
// كرسي لاونج واطي بكتان أعمق وإطار خشب (بديل الفوتيهات المغسولة)
function loungeChair(g, base, cx, cy, rotY) {
  const grp = new THREE.Group();
  grp.position.set(cx, base, -cy); grp.rotation.y = rotY; g.add(grp);
  const linen = new THREE.MeshStandardMaterial({ color: 0x9c7c54, roughness: 1, envMapIntensity: 0.2,
    roughnessMap: roughMap('fabric', 3),
    normalMap: tex('linen-nor.jpg', 3, false), normalScale: new THREE.Vector2(1.05, 1.05) });
  const linenSeat = new THREE.MeshStandardMaterial({ color: 0xa8885e, roughness: 1, envMapIntensity: 0.2,
    roughnessMap: roughMap('fabric', 3),
    normalMap: tex('linen-nor.jpg', 3, false), normalScale: new THREE.Vector2(1.05, 1.05) });
  const wood = MAT.walnut;
  // محليًا: الكرسي يواجه -z (جنوب في المخطط قبل التدوير)
  const seat = new THREE.Mesh(cushionGeometry(0.66, 0.6, 0.17).geo, linenSeat);
  seat.rotation.x = -Math.PI / 2; seat.position.set(0, 0.4, 0.02);
  const back = new THREE.Mesh(cushionGeometry(0.66, 0.58, 0.16).geo, linen);
  back.position.set(0, 0.68, 0.3); back.rotation.x = 0.16;
  seat.castShadow = back.castShadow = true; seat.receiveShadow = back.receiveShadow = true;
  grp.add(seat, back);
  for (const sx of [-0.36, 0.36]) { // جوانب خشب: رجل أمامية + مسند + رجل خلفية
    const legF = new THREE.Mesh(roundedBoxGeometry(0.045, 0.62, 0.045, 0.012), wood);
    legF.position.set(sx, 0.31, -0.26); legF.rotation.x = 0.06;
    const arm = new THREE.Mesh(roundedBoxGeometry(0.055, 0.04, 0.62, 0.016), wood);
    arm.position.set(sx, 0.62, 0.02);
    const legB = new THREE.Mesh(roundedBoxGeometry(0.045, 0.66, 0.045, 0.012), wood);
    legB.position.set(sx, 0.33, 0.3); legB.rotation.x = -0.14;
    legF.castShadow = arm.castShadow = legB.castShadow = true;
    grp.add(legF, arm, legB);
  }
  const rail = new THREE.Mesh(roundedBoxGeometry(0.72, 0.05, 0.05, 0.016), wood);
  rail.position.set(0, 0.3, -0.27); grp.add(rail);
  contactShadow(g, cx - 0.5, cx + 0.5, cy - 0.5, cy + 0.5, base, 0.36);
}
// أرضية خشب مطفية + سجادة منسوجة + بقعة ضوء شباك (صالة الدور الأول فقط)
function livingFloor(g, base) {
  const woodTex = tex('floorwood-diff.jpg', 1); const woodNor = tex('floorwood-nor.jpg', 1, false);
  const map = woodTex.clone(); map.repeat.set(3.2, 2.6); map.needsUpdate = true;
  const nor = woodNor.clone(); nor.repeat.set(3.2, 2.6); nor.needsUpdate = true;
  const floorMat = new THREE.MeshStandardMaterial({ map, normalMap: nor,
    normalScale: new THREE.Vector2(0.5, 0.5), color: 0xc79f6d, roughness: 0.95,
    roughnessMap: roughMap('floor', 3.2, 2.6), envMapIntensity: 0.22 });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 5.8), floorMat);
  fl.rotation.x = -Math.PI / 2; fl.position.set(-4.2, base + 0.018, -1.9);
  fl.receiveShadow = true; fl.name = 'living-wood-floor'; g.add(fl);
  // سجادة: جسم بسمك وحافة، نسيج حلقات بتباين، تحت الترابيزة وحواف الكنبة
  const rMap = rugTexture().clone(); rMap.repeat.set(4.6, 3.4); rMap.needsUpdate = true;
  const rugMat = new THREE.MeshStandardMaterial({ map: rMap, bumpMap: rMap, bumpScale: 0.8,
    roughness: 1, roughnessMap: roughMap('fabric', 4.6, 3.4), envMapIntensity: 0.15 });
  const rugEdge = new THREE.MeshStandardMaterial({ color: 0x9a7c55, roughness: 1 });
  const rug = new THREE.Mesh(roundedBoxGeometry(4.7, 0.028, 3.45, 0.013),
    [rugEdge, rugEdge, rugMat, rugEdge, rugEdge, rugEdge]);
  rug.position.set(-4.28, base + 0.032, -2.28);
  rug.receiveShadow = true; rug.castShadow = false; rug.name = 'living-rug'; g.add(rug);
  // بقعة ضوء شباك ناعمة مائلة على السجادة من جهة الحائط الشمال
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(128, 128, 18, 128, 128, 126);
  gr.addColorStop(0, 'rgba(255,236,200,0.85)'); gr.addColorStop(0.62, 'rgba(255,226,178,0.34)');
  gr.addColorStop(1, 'rgba(255,226,178,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 256, 256);
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.34,
      blending: THREE.AdditiveBlending, depthWrite: false }));
  patch.rotation.x = -Math.PI / 2; patch.rotation.z = 0.5;
  patch.position.set(-5.15, base + 0.052, -1.75); patch.renderOrder = 3; g.add(patch);
  // سبوت ضوء شباك فعلي من الشمال يرمي ظل الكنبة على السجادة
  const spot = new THREE.SpotLight(0xffe7c4, 36, 14, 0.78, 1, 1.6);
  spot.position.set(-7.55, base + 2.45, -0.55);
  spot.target.position.set(-3.6, base + 0.1, -2.5);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.025;
  g.add(spot, spot.target);
  // Area light بديل للشباك الشمال: RectAreaLightUniformsLib غائب من
  // site/lib/addons (المتاح: OrbitControls/RoomEnvironment/GLTFLoader بس)،
  // وRectAreaLight من غيره ما بيشتغلش صح — فغسلة نهار واسعة بسبوت ناعم
  // جدًا (penumbra=1، زاوية واسعة، بلا ظل) + سبوت الظل اللي فوق يفضل.
  const winWash = new THREE.SpotLight(0xffe9c8, 15, 13, 1.08, 1, 1.45);
  winWash.position.set(-7.6, base + 2.25, -1.45);
  winWash.target.position.set(-3.7, base + 0.55, -2.25);
  winWash.name = 'window-area-wash';
  g.add(winWash, winWash.target);
  // ستارة شفافة مموّجة على شباك الحائط الشمال + توهج نهار وراها
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.35),
    new THREE.MeshBasicMaterial({ color: 0xf7ecd2, transparent: true, opacity: 0.85 }));
  glow.rotation.y = Math.PI / 2; glow.position.set(-7.79, base + 1.62, -1.45); g.add(glow);
  const sheerGeo = new THREE.PlaneGeometry(5.2, 2.5, 120, 1);
  const sp = sheerGeo.attributes.position;
  for (let i = 0; i < sp.count; i++)
    sp.setZ(i, Math.sin(sp.getX(i) * 13.5) * 0.045 + Math.sin(sp.getX(i) * 4.2) * 0.03);
  sheerGeo.computeVertexNormals();
  const sheer = new THREE.Mesh(sheerGeo, new THREE.MeshStandardMaterial({ color: 0xf3e8d2,
    transparent: true, opacity: 0.55, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.2 }));
  sheer.rotation.y = Math.PI / 2; sheer.position.set(-7.68, base + 1.55, -1.45);
  sheer.name = 'living-sheer'; g.add(sheer);
}

// ---------- Volumetrics مزيف: شعاع شباك + غبار (صالة الدور الأول بس) ----------
// لوحان شفافان متدرجان متقاطعان من الشباك الشمال لجهة السجادة + 140 ذرة
// غبار بتتحرك ببطء. بيظهر جوه الصالة بس (tour.js بينده updateLivingFx)،
// وبيتخفى في العلوي وباقي الأدوار. DOF/Bloom الحقيقيين مستبعدين: مفيش
// EffectComposer/UnrealBloomPass/BokehPass في site/lib/addons، وإضافتهم
// مكتبات جديدة + تكلفة موبايل — البديل هالات emission اللي فوق.
let livingFx = null;
function shaftTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  const along = ctx.createLinearGradient(0, 0, 256, 0);
  along.addColorStop(0, 'rgba(255,236,200,0.85)');
  along.addColorStop(0.55, 'rgba(255,230,190,0.32)');
  along.addColorStop(1, 'rgba(255,230,190,0)');
  ctx.fillStyle = along; ctx.fillRect(0, 0, 256, 128);
  ctx.globalCompositeOperation = 'destination-in';
  const across = ctx.createLinearGradient(0, 0, 0, 128);
  across.addColorStop(0, 'rgba(0,0,0,0)'); across.addColorStop(0.28, 'rgba(0,0,0,1)');
  across.addColorStop(0.72, 'rgba(0,0,0,1)'); across.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = across; ctx.fillRect(0, 0, 256, 128);
  return new THREE.CanvasTexture(c);
}
function livingVolumetrics(g, base) {
  const fx = new THREE.Group(); fx.name = 'living-volumetrics'; fx.visible = false;
  const from = new THREE.Vector3(-7.72, base + 1.95, -1.45);
  const to = new THREE.Vector3(-3.55, base + 0.12, -2.35);
  const dir = to.clone().sub(from), len = dir.length(); dir.normalize();
  const texShaft = shaftTexture();
  for (const [roll, opacity, width] of [[0, 0.21, 2.5], [1.15, 0.12, 1.9]]) {
    const geo = new THREE.PlaneGeometry(len, width);
    geo.translate(len / 2, 0, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texShaft, transparent: true,
      opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const yAxis = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const zAxis = new THREE.Vector3().crossVectors(dir, yAxis).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, yAxis, zAxis));
    m.rotateX(roll);
    m.position.copy(from); m.renderOrder = 5;
    fx.add(m);
  }
  // ذرات غبار حتمية جوه مسار الشعاع
  const N = 140, posArr = new Float32Array(N * 3), seeds = [];
  let seed = 4242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
  const up2 = new THREE.Vector3().crossVectors(side, dir).normalize();
  for (let i = 0; i < N; i++) {
    const t = 0.06 + rnd() * 0.88, a = (rnd() - 0.5) * 1.7, b = (rnd() - 0.5) * 0.4;
    const p = from.clone().addScaledVector(dir, t * len).addScaledVector(side, a).addScaledVector(up2, b);
    posArr.set([p.x, Math.max(base + 0.15, p.y), p.z], i * 3);
    seeds.push(rnd() * 6.28);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe9c4, size: 0.013,
    transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  dust.renderOrder = 5;
  fx.add(dust);
  g.add(fx);
  livingFx = { group: fx, dust, basePos: posArr.slice(), seeds };
}
export function updateLivingFx(timeSec, active) {
  if (!livingFx) return false;
  livingFx.group.visible = !!active;
  if (!active) return false;
  const pos = livingFx.dust.geometry.attributes.position;
  for (let i = 0; i < livingFx.seeds.length; i++) {
    const ph = livingFx.seeds[i], b = i * 3;
    pos.array[b] = livingFx.basePos[b] + Math.sin(timeSec * 0.11 + ph) * 0.05;
    pos.array[b + 1] = livingFx.basePos[b + 1] + Math.sin(timeSec * 0.07 + ph * 1.7) * 0.045;
    pos.array[b + 2] = livingFx.basePos[b + 2] + Math.cos(timeSec * 0.09 + ph) * 0.05;
  }
  pos.needsUpdate = true;
  return true;
}
export const livingFxVisible = () => !!livingFx?.group.visible;

export function decorate(floor, opts = {}) {
  const g = new THREE.Group(); g.name = 'furniture-extras';
  const base = floor.base;
  livingFx = null;
  if (floor.id === 'floor1') {
    // الصالة المخبوزة (Blender lightmap) تحل محل الصالة الإجرائية كلها؛
    // الحجميات المزيفة تفضل لأنها لا تُخبز على أسطح
    if (!opts.bakedLiving) livingFloor(g, base);
    livingVolumetrics(g, base);
    // Scatter أرضي مدروس بره مسارات المشي: نبات جنب المكتبة + كومة كتب
    // جنب ذراع الكنبة اليمين (جوه بصمة الكنبة/المكتبة المحظورة أصلًا)
    if (!opts.bakedLiving) {
      vasePlant(g, -1.02, 4.08, base, 0, 1.35);
      for (let k = 0; k < 3; k++)
        bevelBox(g, -2.28, -1.98, 3.62, 3.86, base, k * 0.045, 0.042 + k * 0.045,
          new THREE.MeshStandardMaterial({ color: [0x7a5238, 0xcbb28e, 0x6d7256][k], roughness: 0.88 }), 0.01, 'floor-books');
      bookcaseLit(g, base); livingSofa(g, base); stoneCoffeeTable(g, base); arcLamp(g, base);
      loungeChair(g, base, -6.95, 1.05, -0.62);
      loungeChair(g, base, -1.62, 1.05, 0.62);
    }
    bathroom(g, base);
    // وسائد رمي مستقرة على وسائد الظهر والمقاعد، ألوان أعمق من المغسول
    if (!opts.bakedLiving) cushion(g, -5.72, 3.82, base, 0.7, 0.5, 0.5, 0.16, 0xe2d0ac, 0.14, -0.2);
    if (!opts.bakedLiving) cushion(g, -3.05, 3.82, base, 0.7, 0.5, 0.5, 0.16, 0xd8c096, -0.12, -0.2);
    if (!opts.bakedLiving) cushion(g, -4.38, 3.8, base, 0.66, 0.6, 0.38, 0.15, 0x8a5a34, 0.03, -0.2);
    if (!opts.bakedLiving) puff(g, -5.62, 2.62, base, 0.53, 0.82, 0.62, 0.07,
      new THREE.MeshStandardMaterial({ color: 0xc7a878, roughness: 1, envMapIntensity: 0.18,
        normalMap: tex('linen-nor.jpg', 3, false), normalScale: new THREE.Vector2(1, 1) }), { rotY: 0.16 });
    box(g, 1.43, 4.56, 4.24, 4.3, base, 1.6, 2.68, MAT.oak, 'kitchen-upper-wood');
    for (const gx of [2.2, 2.98, 3.76])
      box(g, gx, gx + 0.025, 4.22, 4.245, base, 1.62, 2.66, MAT.walnut, 'kitchen-groove');
    box(g, 1.43, 4.56, 4.22, 4.245, base, 1.56, 1.6, MAT.ledWarm, 'kitchen-under-led');
  }
  if (floor.id === 'floor2') {
    contactShadow(g, -2.3, 1.1, 3.2, 4.2, base, 0.3);
    cushion(g, -1.5, 3.78, base, 0.66, 0.5, 0.5, 0.15, 0xf0e4cc, 0.1, -0.16);
    cushion(g, -0.05, 3.78, base, 0.66, 0.5, 0.5, 0.15, 0x93a884, -0.08, -0.16);
  }
  if (floor.id === 'floor3') {
    contactShadow(g, -4.8, -0.6, 2.8, 3.8, base, 0.3);
    cushion(g, -3.9, 3.38, base, 0.66, 0.5, 0.5, 0.15, 0xf0e4cc, 0.1, -0.16);
    cushion(g, -1.5, 3.38, base, 0.66, 0.5, 0.5, 0.15, 0xb98a5e, -0.08, -0.16);
    box(g, 3.72, 6.58, 0.98, 2.12, base, 0.76, 0.8, MAT.stone, 'dining-stone-top');
  }
  if (floor.id === 'floor4' || floor.id === 'floor5') {
    const dark = floor.id === 'floor5';
    contactShadow(g, -1.15, 1.15, 2.2, 4.65, base, 0.32);
    cushion(g, -0.48, 4.02, base, 0.74, 0.72, 0.46, 0.16, 0xf2e7d3, 0.03, -0.16);
    cushion(g, 0.48, 4.02, base, 0.74, 0.72, 0.46, 0.16, 0xf2e7d3, -0.03, -0.16);
    cushion(g, 0, 3.72, base, 0.68, 0.66, 0.36, 0.14, dark ? 0x8a6a52 : 0x9a5f38, 0, -0.16);
    throwBlanket(g, -0.95, 0.95, 2.62, base, 0.62, dark ? 0xa89880 : 0xc4a582);
    tableLamp(g, -1.65, 4.35, base, 0.66);
    tableLamp(g, 1.65, 4.35, base, 0.66);
    vasePlant(g, -1.65, 4.18, base, 0.66, 0.55);
  }
  if (floor.id === 'roof') {
    contactShadow(g, -6.45, -2.95, 0.4, 1.4, base, 0.3);
    cushion(g, -5.6, 1.0, base, 0.58, 0.48, 0.48, 0.14, 0xf0e4cc, 0.1, -0.16);
    cushion(g, -3.8, 1.0, base, 0.58, 0.48, 0.48, 0.14, 0x93a884, -0.08, -0.16);
  }
  return g;
}

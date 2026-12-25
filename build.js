// يفك ترميز الأصول الثنائية (الموديل والصور) من base64 ويجهز مجلد dist للنشر.
const fs = require('fs');
const path = require('path');
const dist = path.join(__dirname, 'dist');
fs.mkdirSync(path.join(dist, 'images'), { recursive: true });
for (const f of ['index.html', 'model-viewer.min.js', 'meshopt_decoder.js']) {
  fs.copyFileSync(path.join(__dirname, f), path.join(dist, f));
}
const parts = fs.readdirSync(path.join(__dirname, 'assets'))
  .filter(f => f.startsWith('building.glb.b64.part')).sort();
const b64 = parts.map(f => fs.readFileSync(path.join(__dirname, 'assets', f), 'utf8')).join('');
fs.writeFileSync(path.join(dist, 'building.glb'), Buffer.from(b64, 'base64'));
const images = JSON.parse(fs.readFileSync(path.join(__dirname, 'assets', 'images.json'), 'utf8'));
for (const [name, data] of Object.entries(images)) {
  fs.writeFileSync(path.join(dist, 'images', name), Buffer.from(data, 'base64'));
}
console.log('dist ready:', fs.statSync(path.join(dist, 'building.glb')).size, 'bytes model,', Object.keys(images).length, 'images');

// يفك ترميز الأصول الثنائية (موديلات الأدوار والصور) من base64 ويجهز dist للنشر.
// يتحقق من سلامة كل أصل بـ SHA-256 وحجمه من checksums.json، ويفشل بوضوح عند أي اختلاف.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = __dirname, dist = path.join(root, 'dist');
const checksums = JSON.parse(fs.readFileSync(path.join(root, 'checksums.json'), 'utf8'));
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
// copy text files (index.html, data.js, sw.js, manifest, lib/)
(function copy(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['assets', 'dist', 'build.js', 'vercel.json', 'README.md', 'checksums.json'].includes(e.name) && !rel) continue;
    const src = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) copy(src, r);
    else { fs.mkdirSync(path.join(dist, path.dirname(r)), { recursive: true }); fs.copyFileSync(src, path.join(dist, r)); }
  }
})(root, '');
// decode base64 asset parts: name__with__slashes.ext.b64.partNN
const groups = {};
for (const f of fs.readdirSync(path.join(root, 'assets')).sort()) {
  const m = f.match(/^(.*)\.b64\.part(\d+)$/);
  // تجاهل بقايا النسخ القديمة في الريبو (مش في checksums.json) بدل إفشال النشر
  if (!m || !checksums[m[1].replace(/__/g, '/')]) { console.log('skipping legacy file in assets/:', f); continue; }
  (groups[m[1]] = groups[m[1]] || []).push(f);
}
const seen = new Set();
for (const [name, parts] of Object.entries(groups)) {
  const rel = name.replace(/__/g, '/');
  seen.add(rel);
  parts.sort();
  parts.forEach((p, i) => {
    const idx = Number(p.match(/\.part(\d+)$/)[1]);
    if (idx !== i) { console.error(`BUILD FAILED: ${rel} missing part ${i} (found ${p})`); process.exit(1); }
  });
  const b64 = parts.map(p => fs.readFileSync(path.join(root, 'assets', p), 'utf8').trim()).join('');
  if (!/^[A-Za-z0-9+/=]+$/.test(b64)) { console.error('BUILD FAILED:', rel, 'invalid base64 content'); process.exit(1); }
  const buf = Buffer.from(b64, 'base64');
  const want = checksums[rel];
  if (!want) { console.error('BUILD FAILED:', rel, 'not listed in checksums.json'); process.exit(1); }
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (buf.length !== want.bytes || sha !== want.sha256) {
    console.error(`BUILD FAILED: ${rel} integrity mismatch (bytes ${buf.length} vs ${want.bytes}, sha256 ${sha} vs ${want.sha256})`);
    process.exit(1);
  }
  const dst = path.join(dist, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, buf);
  console.log(rel, buf.length, 'bytes sha256 OK');
}
for (const rel of Object.keys(checksums)) {
  if (!seen.has(rel)) { console.error('BUILD FAILED: checksums.json lists missing asset', rel); process.exit(1); }
}
console.log('dist ready — all', seen.size, 'assets verified');

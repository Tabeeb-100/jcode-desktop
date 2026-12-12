const fs = require('fs');
const h = fs.readFileSync('renderer/index.html', 'utf8');
const refs = [...h.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|jpg))"/g)].map(m => m[1]);
let bad = 0;
for (const r of refs) {
  if (!fs.existsSync('renderer/' + r)) { console.log('MISSING', r); bad++; }
}
console.log(refs.length + ' assets, ' + bad + ' missing');
const caps = fs.readFileSync('renderer/capabilities-v2.js', 'utf8');
console.log('capabilities:', (caps.match(/id:/g) || []).length);
const ids = [...caps.matchAll(/id:'([^']+)'/g)].map(m => m[1]);
const dup = ids.filter((v, i) => ids.indexOf(v) !== i);
console.log('duplicate ids:', dup.length ? dup.join(', ') : 'none');

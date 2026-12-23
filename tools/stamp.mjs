// Run before every push: node tools/stamp.mjs
// GitHub Pages lets browsers keep files for ten minutes, one by one, so an
// update could load half old and half new. This gives every file a version
// from its contents and points the pages at those exact versions.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), h = f => createHash('sha1').update(readFileSync(new URL(f, root))).digest('hex').slice(0, 8), js = readdirSync(new URL('js/', root)).filter(f => f.endsWith('.js')).sort();
for (const [page, up] of [['index.html', './'], ['tools/check.html', '../']]) {
  const map = JSON.stringify({ imports: Object.fromEntries([...js.map(f => 'js/' + f), 'vendor/three.module.min.js'].map(f => [up + f, `${up}${f}?v=${h(f)}`])) });
  let s = readFileSync(new URL(page, root), 'utf8').replace(/<script type="importmap">.*?<\/script>\n?/s, '');
  s = s.replace(/<script type="module"/, `<script type="importmap">${map}</script>\n<script type="module"`).replace(/js\/main\.js(\?v=\w+)?"><\/script>/, `js/main.js?v=${h('js/main.js')}"></script>`).replace(/css\/app\.css(\?v=\w+)?"/, `css/app.css?v=${h('css/app.css')}"`);
  writeFileSync(new URL(page, root), s);
}
console.log('stamped', js.length, 'files');

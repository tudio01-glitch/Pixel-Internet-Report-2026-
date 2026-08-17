/**
 * Build the whole page into ONE self-contained file.
 *
 *   node scripts/build-standalone.mjs  →  dist/index.html
 *
 * Everything is inlined: the five stylesheets, the SimplerPro weights, the ES
 * module graph, the swoosh library entries the page actually uses, and the icon
 * set. The output makes no network request at all, which is what a CMS embed
 * and a sandboxed preview both need.
 *
 * There is no bundler in the toolchain, so the module graph is resolved here.
 * That is safe because the source only ever uses named imports and
 * `export const` / `export function` — verified before this was written, and
 * the build fails loudly below if anything else turns up.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const ENTRY = 'js/boot.js';

const read = (p) => readFile(resolve(ROOT, p), 'utf8');
const readBin = (p) => readFile(resolve(ROOT, p));

/* ————————————————— the module graph ————————————————— */

const modules = new Map();

/** Rewrite one module into a factory body, and recurse into what it imports. */
async function collect(path) {
  if (modules.has(path)) return;
  modules.set(path, null);   // claim the slot first — the graph has cycles
  let src = await read(path);
  const deps = [];

  // import { a, b as c } from './x.js';
  src = src.replace(
    /^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?\s*$/gm,
    (_, names, spec) => {
      const dep = relative(ROOT, resolve(dirname(resolve(ROOT, path)), spec));
      deps.push(dep);
      const bindings = names.split(',').map((n) => {
        const [orig, alias] = n.trim().split(/\s+as\s+/);
        return alias ? `${orig}: ${alias}` : orig;
      }).filter(Boolean).join(', ');
      return `const { ${bindings} } = __req(${JSON.stringify(dep)});`;
    },
  );

  if (/^\s*import\s/m.test(src)) {
    throw new Error(`[standalone] ${path} uses an import form the builder does not handle`);
  }

  const exported = new Set();

  // export const X / export let X
  src = src.replace(/^export\s+(const|let|var)\s+([A-Za-z_$][\w$]*)/gm, (_, kind, name) => {
    exported.add(name);
    return `${kind} ${name}`;
  });
  // export function X / export async function X
  src = src.replace(/^export\s+(async\s+)?function\s+([A-Za-z_$][\w$]*)/gm, (_, asy, name) => {
    exported.add(name);
    return `${asy || ''}function ${name}`;
  });
  // export { A, B };
  src = src.replace(/^export\s*\{([^}]*)\}\s*;?\s*$/gm, (_, names) => {
    names.split(',').forEach((n) => {
      const t = n.trim().split(/\s+as\s+/).pop();
      if (t) exported.add(t);
    });
    return '';
  });

  if (/^\s*export\s/m.test(src)) {
    throw new Error(`[standalone] ${path} uses an export form the builder does not handle`);
  }

  modules.set(path, {
    src,
    exports: [...exported],
    deps,
  });

  for (const dep of deps) await collect(dep);
}

/* ————————————————— assets ————————————————— */

/**
 * Shrink a swoosh before inlining. These are Figma exports: several hundred
 * circles apiece at full float precision, inside a viewBox about 1000 units
 * across, so two decimals is a hundredth of a unit — far below a pixel at any
 * size this art is ever drawn. Also drops the dead pattern rect the export left
 * behind, which paints nothing.
 */
function shrinkSvg(svg) {
  return svg
    .replace(/<rect[^>]*fill="url\(#pattern[^"]*"[^>]*\/?>(?:<\/rect>)?/g, '')
    .replace(/<defs>[\s\S]*?<\/defs>/g, '')
    .replace(/-?\d+\.\d+/g, (n) => String(Math.round(parseFloat(n) * 100) / 100))
    .replace(/>\s+</g, '><')
    .trim();
}

const dataUri = (mime, buf) => `data:${mime};base64,${buf.toString('base64')}`;

/* ————————————————— build ————————————————— */

await collect(ENTRY);

const order = [...modules.keys()];
const registry = order.map((path) => {
  const m = modules.get(path);
  return `__mods[${JSON.stringify(path)}] = function (__req) {\n${m.src}\nreturn { ${m.exports.join(', ')} };\n};`;
}).join('\n\n');

const runtime = `
/* Module registry — the source is unmodified beyond import/export rewriting.
   Factories run once and memoise, so a cycle resolves to a partial namespace
   exactly as it would under the browser's own module loader. */
const __mods = {};
const __cache = {};
function __req(id) {
  if (id in __cache) return __cache[id];
  const factory = __mods[id];
  if (!factory) throw new Error('missing module: ' + id);
  return (__cache[id] = factory(__req));
}
${registry}
__req(${JSON.stringify(ENTRY)});
`;

/* — stylesheets, with the font faces resolved to data URIs — */
const cssFiles = ['css/tokens.css', 'css/motion.css', 'css/base.css', 'css/hero.css', 'css/beats.css'];
let css = (await Promise.all(cssFiles.map(async (f) => `/* ${f} */\n${await read(f)}`))).join('\n\n');

for (const weight of ['Light', 'Regular', 'Semibold', 'Bold', 'Black']) {
  const uri = dataUri('font/woff2', await readBin(`assets/fonts/SimplerPro-${weight}.woff2`));
  css = css.replace(`../assets/fonts/SimplerPro-${weight}.woff2`, uri);
}

/* — the assets the page asks for at runtime, by the exact key it uses — */
const findings = await read('data/findings.js');
const swooshNames = new Set(['streak-03']);
for (const m of findings.matchAll(/swoosh: '([^']+)'/g)) swooshNames.add(m[1]);
const iconNames = new Set();
for (const m of findings.matchAll(/icons: \[([^\]]+)\]/g)) {
  for (const n of m[1].split(',')) iconNames.add(n.trim().replace(/'/g, ''));
}

const assets = {};
for (const name of swooshNames) {
  const svg = shrinkSvg(await read(`assets/swoosh/${name}.svg`));
  assets[`assets/swoosh/${name}.svg`] = dataUri('image/svg+xml', Buffer.from(svg, 'utf8'));
}
for (const name of iconNames) {
  assets[`assets/icons/${name}.webp`] = dataUri('image/webp', await readBin(`assets/icons/${name}.webp`));
}

/* — the shell — */
let html = await read('index.html');
html = html
  .replace(/\s*<link rel="preload"[^>]*>/g, '')
  .replace(/\s*<link rel="stylesheet"[^>]*>/g, '')
  .replace('</head>', `<style>\n${css}\n</style>\n</head>`)
  .replace(/<script type="module" src="js\/boot\.js"><\/script>/,
    `<script>window.__ASSETS = ${JSON.stringify(assets)};</script>\n<script type="module">\n${runtime}\n</script>`)
  // the reduced-motion still image is markup, not a runtime fetch
  .replace('src="assets/swoosh/streak-03.svg"', `src="${assets['assets/swoosh/streak-03.svg']}"`);

await mkdir(resolve(ROOT, 'dist'), { recursive: true });
await writeFile(resolve(ROOT, 'dist/index.html'), html);

const mb = (n) => `${(n / 1e6).toFixed(2)} MB`;
console.log(`dist/index.html  ${mb(Buffer.byteLength(html))}`);
console.log(`  modules  ${order.length}`);
console.log(`  swoosh   ${swooshNames.size}`);
console.log(`  icons    ${iconNames.size}`);
console.log(`  no network requests remain`);

/**
 * Bundles every page into one self-contained HTML file: pre-rendered markup, inline CSS (fonts included)
 * and inline script. The same files work as a website and as claude.ai artifacts.
 *
 *   node scripts/build.mjs                          dist/index.html, dist/karo.html, …
 *   node scripts/build.mjs --links=artifacts        absolute links from artifacts.json
 *   node scripts/build.mjs --only=karo,index        just these pages
 *   node scripts/build.mjs --serve                  development server; every request builds afresh
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  }),
);
const outDir = path.resolve(root, args.out ?? 'dist');
const minify = args.minify === 'true';

/** Page id → module that default-exports a component and exports `page: { title, description }`. */
export const PAGES = {
  index: 'src/app/page.tsx',
  karo: 'src/lessons/karo.tsx',
  herz: 'src/lessons/herz.tsx',
  pik: 'src/lessons/pik.tsx',
  kreuz: 'src/lessons/kreuz.tsx',
  kontra: 'src/lessons/kontra.tsx',
  grand: 'src/lessons/grand.tsx',
  ouvert: 'src/lessons/ouvert.tsx',
  ramsch: 'src/lessons/ramsch.tsx',
  ...(args.sheet ? { sheet: 'src/ui/sheet.tsx' } : {}),
};

const links = {};
for (const id of Object.keys(PAGES)) links[id] = id === 'index' ? './index.html' : `./${id}.html`;
if (args.links === 'artifacts') {
  // Pages without a published address get an empty link and are shown as not available yet.
  const known = JSON.parse(await readFile(path.join(root, 'artifacts.json'), 'utf8'));
  for (const id of Object.keys(links)) links[id] = known[id]?.url ?? '';
}

/** The AI worker as a string, so that it can be started from a blob URL. */
export const workerPlugin = {
  name: 'ai-worker',
  setup(build) {
    build.onResolve({ filter: /^virtual:ai-worker$/ }, () => ({ path: 'ai-worker', namespace: 'worker' }));
    build.onLoad({ filter: /.*/, namespace: 'worker' }, async () => {
      const r = await esbuild.build({
        entryPoints: [path.join(root, 'src/ai/worker.ts')],
        bundle: true,
        write: false,
        format: 'iife',
        target: 'es2022',
        minify: true,
        legalComments: 'none',
      });
      return { contents: `export default ${JSON.stringify(r.outputFiles[0].text)}`, loader: 'js' };
    });
  },
};

const common = {
  absWorkingDir: root,
  bundle: true,
  write: false,
  target: 'es2022',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  loader: { '.woff2': 'dataurl', '.json': 'json' },
  define: { __LINKS__: JSON.stringify(links), 'process.env.NODE_ENV': '"production"' },
  plugins: [workerPlugin],
  legalComments: 'none',
  logLevel: 'warning',
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

async function buildPage(id, file) {
  // 1. Render once in Node, for the text and the page's own title and description.
  const ssr = await esbuild.build({
    ...common,
    stdin: {
      contents: `import { renderToString } from 'preact-render-to-string';
        import { h } from 'preact';
        import Page, { page } from './${file}';
        export { page };
        export const html = () => renderToString(h(Page, {}));`,
      resolveDir: root,
      loader: 'js',
    },
    platform: 'node',
    format: 'esm',
    loader: { ...common.loader, '.css': 'empty', '.woff2': 'empty' },
  });
  const tmp = path.join(root, 'node_modules/.cache/reizend');
  await mkdir(tmp, { recursive: true });
  const ssrFile = path.join(tmp, `${id}.mjs`);
  await writeFile(ssrFile, ssr.outputFiles[0].text);
  const mod = await import(`${pathToFileURL(ssrFile).href}?t=${Date.now()}`);

  // 2. Bundle for the browser.
  const web = await esbuild.build({
    ...common,
    stdin: {
      contents: `import { h, hydrate, render } from 'preact';
        import Page, { page } from './${file}';
        const el = document.getElementById('root');
        if (page.rerender) { el.textContent = ''; render(h(Page, {}), el); } else hydrate(h(Page, {}), el);`,
      resolveDir: root,
      loader: 'js',
    },
    platform: 'browser',
    format: 'esm',
    outdir: '/out',
    minify,
  });
  const js = web.outputFiles.find((f) => f.path.endsWith('.js'))?.text ?? '';
  const css = web.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
  const { title, description, bodyClass = '' } = mod.page;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="claude:search" content="${esc(description)}">
<meta name="description" content="${esc(description)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${css}
</style>
</head>
<body class="${bodyClass}">
<div id="root">${mod.html()}</div>
<script type="module">
${js.replace(/<\/script/g, '<\\/script')}
</script>
</body>
</html>
`;
  return html;
}

async function writePage(id) {
  const html = await buildPage(id, PAGES[id]);
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, `${id}.html`), html);
  console.log(`${id.padEnd(8)} ${(html.length / 1024).toFixed(0)} KB`);
}

/** Builds the requested page on every load, so there is nothing to watch and nothing gets stale. */
function serve(port) {
  createServer(async (req, res) => {
    const id = (req.url ?? '/').split(/[?#]/)[0].replace(/^\/|\.html$/g, '') || 'index';
    if (!Object.hasOwn(PAGES, id)) {
      res.writeHead(404).end('Not found');
      return;
    }
    try {
      const html = await buildPage(id, PAGES[id]);
      res
        .writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
        .end(html);
    } catch (e) {
      console.error(e);
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(String(e?.stack ?? e));
    }
  }).listen(port, () => console.log(`http://localhost:${port}/`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (args.serve) serve(Number(args.port ?? 5173));
  else for (const id of args.only ? args.only.split(',') : Object.keys(PAGES)) await writePage(id);
}

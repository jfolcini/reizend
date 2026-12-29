/**
 * Bundles every page into one self-contained HTML file: pre-rendered markup, inline CSS (fonts included)
 * and inline script. The same files work as a website and as claude.ai artifacts.
 *
 *   node scripts/build.ts                          dist/index.html, dist/karo.html, …
 *   node scripts/build.ts --links=artifacts        absolute links from artifacts.json, no security policy (the host has its own)
 *   node scripts/build.ts --only=karo,index        just these pages
 *   node scripts/build.ts --readable               not minified, to find a mistake in the finished page
 *   node scripts/build.ts --serve                  development server; every request builds afresh
 *   node scripts/build.ts --serve --host=0.0.0.0   the same for a phone in the same network
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import { type BuildOptions, build, type Plugin } from 'esbuild'

import { SUIT_PATH } from '../src/ui/suit-shapes.ts'
import { contentSecurityPolicy } from './csp.ts'
import { isMain } from './is-main.ts'

const root = path.resolve(import.meta.dirname, '..')

/** Page id → module that default-exports a component and exports `page: { title, description }`. */
export const PAGES: Readonly<Record<string, string>> = {
  index: 'src/app/page.tsx',
  karo: 'src/lessons/karo.tsx',
  herz: 'src/lessons/herz.tsx',
  pik: 'src/lessons/pik.tsx',
  kreuz: 'src/lessons/kreuz.tsx',
  kontra: 'src/lessons/kontra.tsx',
  grand: 'src/lessons/grand.tsx',
  ouvert: 'src/lessons/ouvert.tsx',
  ramsch: 'src/lessons/ramsch.tsx',
}
/** For looking at, never part of a build unless asked for. */
const EXTRA: Readonly<Record<string, string>> = { sheet: 'src/ui/sheet.tsx' }

export interface PageOptions {
  /** Where the other pages live, by page id. */
  links: Readonly<Record<string, string>>
  /** The host of the artifacts puts scripts of its own into the page, so there the policy has to be left out. */
  policy: boolean
  minify: boolean
}

/** What a page module exports besides the component. */
interface PageModule {
  page: { title: string; description: string; bodyClass?: string }
  html: () => Promise<string>
}

const localLinks = (): Record<string, string> =>
  Object.fromEntries(Object.keys(PAGES).map((id) => [id, `./${id}.html`]))

/** Pages without a published address get an empty link and are shown as not available yet. */
async function artifactLinks(): Promise<Record<string, string>> {
  const known = JSON.parse(await readFile(path.join(root, 'artifacts.json'), 'utf8')) as Record<
    string,
    { url: string } | undefined
  >
  return Object.fromEntries(Object.keys(PAGES).map((id) => [id, known[id]?.url ?? '']))
}

/** The AI worker as a string, so that it can be started from a blob URL. */
const workerPlugin: Plugin = {
  name: 'ai-worker',
  setup(b) {
    b.onResolve({ filter: /^virtual:ai-worker$/ }, () => ({
      path: 'ai-worker',
      namespace: 'worker',
    }))
    b.onLoad({ filter: /.*/, namespace: 'worker' }, async () => {
      const r = await build({
        entryPoints: [path.join(root, 'src/ai/worker.ts')],
        bundle: true,
        write: false,
        format: 'iife',
        target: 'es2022',
        minify: true,
        legalComments: 'none',
      })
      return { contents: `export default ${JSON.stringify(r.outputFiles[0]?.text)}`, loader: 'js' }
    })
  },
}

const common = (links: PageOptions['links']) =>
  ({
    absWorkingDir: root,
    bundle: true,
    write: false,
    target: 'es2022',
    jsx: 'automatic',
    jsxImportSource: '#ui',
    loader: { '.woff2': 'dataurl', '.json': 'json' },
    define: {
      __LINKS__: JSON.stringify(links),
      'process.env.NODE_ENV': '"production"',
      // Parts of Vue that nobody here uses, so that they stay out of the pages.
      __VUE_OPTIONS_API__: 'false',
      __VUE_PROD_DEVTOOLS__: 'false',
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
    },
    plugins: [workerPlugin],
    legalComments: 'none',
    logLevel: 'warning',
  }) satisfies BuildOptions

/**
 * A white club on the wood of the table, for the tab of the browser. A page without an icon makes every browser ask for
 * /favicon.ico, and Firefox then complains that our own policy forbids it.
 */
const icon = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#7a4a24"/><path transform="translate(4 4)" fill="#fff" d="${SUIT_PATH[3]}"/></svg>`,
)}`

const esc = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

/** Renders a page once in Node, for the text and the page's own title and description. */
async function prerender(
  id: string,
  file: string,
  links: PageOptions['links'],
): Promise<PageModule> {
  const options = common(links)
  const ssr = await build({
    ...options,
    stdin: {
      contents: `import { createSSRApp } from 'vue';
        import { renderToString } from 'vue/server-renderer';
        import Page, { page } from './${file}';
        export { page };
        // Vue would leave a hole where a component fails. Such a page must not be published.
        export async function html() {
          const wrong = [];
          const app = createSSRApp(Page);
          app.config.errorHandler = (e) => wrong.push(e);
          const markup = await renderToString(app);
          if (wrong.length > 0) throw wrong[0];
          return markup;
        }`,
      resolveDir: root,
      loader: 'js',
    },
    platform: 'node',
    format: 'esm',
    loader: { ...options.loader, '.css': 'empty', '.woff2': 'empty' },
  })
  const tmp = path.join(root, 'node_modules/.cache/reizend')
  await mkdir(tmp, { recursive: true })
  const ssrFile = path.join(tmp, `${id}.mjs`)
  await writeFile(ssrFile, ssr.outputFiles[0]?.text ?? '')
  return (await import(`${pathToFileURL(ssrFile).href}?t=${Date.now()}`)) as PageModule
}

/** Script and styles for the browser. */
async function bundle(
  file: string,
  { links, minify }: PageOptions,
): Promise<{ js: string; css: string }> {
  const web = await build({
    ...common(links),
    stdin: {
      contents: `import { createApp, createSSRApp } from 'vue';
        import Page, { page } from './${file}';
        const el = document.getElementById('root');
        if (page.rerender) { el.textContent = ''; createApp(Page).mount(el); } else createSSRApp(Page).mount(el);`,
      resolveDir: root,
      loader: 'js',
    },
    platform: 'browser',
    format: 'esm',
    outdir: '/out',
    minify,
  })
  const text = (ending: string): string =>
    web.outputFiles.find((f) => f.path.endsWith(ending))?.text ?? ''
  return { js: text('.js'), css: text('.css') }
}

export async function buildPage(id: string, options: PageOptions): Promise<string> {
  const file = PAGES[id] ?? EXTRA[id]
  if (file === undefined) throw new Error(`There is no page "${id}".`)
  const { page, html } = await prerender(id, file, options.links)
  const { js, css } = await bundle(file, options)
  const markup = await html()
  const style = `\n${css}\n`
  const script = `\n${js.replaceAll('</script', '<\\/script')}\n`
  const policy = options.policy
    ? `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy({ script, style, markup })}">\n`
    : ''
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
${policy}<title>${esc(page.title)}</title>
<meta name="claude:search" content="${esc(page.description)}">
<meta name="description" content="${esc(page.description)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="${icon}">
<style>${style}</style>
</head>
<body class="${page.bodyClass ?? ''}">
<div id="root">${markup}</div>
<script type="module">${script}</script>
</body>
</html>
`
}

/** Builds the requested page on every load, so there is nothing to watch and nothing gets stale. */
function serve(host: string, port: number, options: PageOptions): void {
  createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost')
    const id = pathname === '/' ? 'index' : path.basename(pathname, '.html')
    if (!Object.hasOwn(PAGES, id) && !Object.hasOwn(EXTRA, id)) {
      res.writeHead(404).end('Not found')
      return
    }
    buildPage(id, options).then(
      (html) =>
        res
          .writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
          })
          .end(html),
      (e: unknown) => {
        console.error(e)
        const text = e instanceof Error ? (e.stack ?? e.message) : String(e)
        res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(text)
      },
    )
  }).listen(port, host, () => console.log(`http://${host}:${port}/`))
}

async function main(): Promise<void> {
  const { values: args } = parseArgs({
    options: {
      links: { type: 'string', default: 'files' },
      out: { type: 'string', default: 'dist' },
      only: { type: 'string' },
      /** With names and line breaks, to find a mistake in the finished page. The server for development always does it. */
      readable: { type: 'boolean', default: false },
      serve: { type: 'boolean', default: false },
      host: { type: 'string', default: 'localhost' },
      port: { type: 'string', default: '5173' },
    },
  })
  const artifacts = args.links === 'artifacts'
  const options: PageOptions = {
    links: artifacts ? await artifactLinks() : localLinks(),
    policy: !artifacts,
    minify: !args.serve && !args.readable,
  }
  if (args.serve) {
    serve(args.host, Number(args.port), options)
    return
  }
  const outDir = path.resolve(root, args.out)
  await mkdir(outDir, { recursive: true })
  for (const id of args.only?.split(',') ?? Object.keys(PAGES)) {
    const html = await buildPage(id, options)
    await writeFile(path.join(outDir, `${id}.html`), html)
    console.log(`${id.padEnd(8)} ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`)
  }
}

if (isMain(import.meta.url)) await main()

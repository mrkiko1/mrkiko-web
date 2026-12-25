import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises'

const page = new URL('../dist/index.html', import.meta.url)
const entry = new URL('../node_modules/.prerender/server.js', import.meta.url)
const { render } = (await import(entry.href)) as { render: () => string }

const html = await readFile(page, 'utf8')
if (!html.includes('<!--app-->')) throw new Error('dist/index.html has no <!--app--> marker')
// preloaded so text does not swap fonts after the first paint
const font = (await readdir(new URL('../dist/assets', import.meta.url))).find((file) => /^instrument-sans-latin-wght-normal-.*\.woff2$/.test(file))
if (!font) throw new Error('dist/assets has no Instrument Sans latin font')
const preload = `<link rel="preload" href="/assets/${font}" as="font" type="font/woff2" crossorigin />`

// a function, so "$" in the markup is not read as a replacement pattern
await writeFile(
  page,
  html.replace('</head>', () => `${preload}</head>`).replace('<!--app-->', () => render()),
)
await copyFile(new URL('../worker/_headers', import.meta.url), new URL('../dist/_headers', import.meta.url))

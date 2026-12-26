import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'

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
const whole = html.replace('</head>', () => `${preload}</head>`).replace('<!--app-->', () => render())
await writeFile(page, whole)

// the browser runs the scripts written into the page only by their fingerprint, so one that was slipped in stays dead
const scripts = [...whole.matchAll(/<script>(.*?)<\/script>/gs)].map(([, code = '']) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
const headers = await readFile(new URL('../worker/_headers', import.meta.url), 'utf8')
await writeFile(new URL('../dist/_headers', import.meta.url), headers.replace('%scripts%', scripts.join(' ')))

// a file, so guessing at addresses doesn't use up the Worker's requests for the day
await writeFile(
  new URL('../dist/404.html', import.meta.url),
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="color-scheme" content="dark"><title>Nothing here</title>Nothing here</html>\n',
)

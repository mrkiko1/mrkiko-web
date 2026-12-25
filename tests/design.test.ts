import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const css = read('src/styles.css')
const token = (name: string) => css.match(new RegExp(`--color-${name}: ([^;]+);`))?.[1]

test('text is readable on every surface it sits on', () => {
  const light = (hex: string) => {
    const [r = 0, g = 0, b = 0] = (hex.match(/\w\w/g) ?? []).map((pair) => {
      const c = Number.parseInt(pair, 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  for (const text of ['foreground', 'muted-foreground'])
    for (const surface of ['background', 'card', 'accent', 'active']) {
      const ratio = (light(token(text) ?? '') + 0.05) / (light(token(surface) ?? '') + 0.05)
      assert.ok(ratio >= 4.5, `${text} on ${surface} is ${ratio.toFixed(2)}`)
    }
})

test('every logo has a file, and every file is a logo', () => {
  const names = [...read('src/logos.tsx').matchAll(/^ {2}([a-z]+): \['/gm)].map((match) => match[1]).sort()
  const files = readdirSync(new URL('../src/assets/logos', import.meta.url)).map((file) => file.replace('.svg', ''))
  assert.deepEqual(names, files.sort())
})

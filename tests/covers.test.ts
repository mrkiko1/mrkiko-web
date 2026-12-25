import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { deflateSync } from 'node:zlib'
import songs from '@me/songs.json'
import { accent, BRIGHTEST, type Color, glow, luminance, moves, pixels, png } from '../scripts/covers'
import { folder } from '../scripts/folder'

/** A two pixel wide png with one filter per row, its checksums left empty because the reader skips them. */
function filtered(rows: number[][]) {
  const chunk = (name: string, data: Buffer) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    return Buffer.concat([length, Buffer.from(name), data, Buffer.alloc(4)])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(2, 0)
  head.writeUInt32BE(rows.length, 4)
  head.set([8, 6, 0, 0, 0], 8)
  return new Uint8Array(
    Buffer.concat([Buffer.alloc(8), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from(rows.flat()))), chunk('IEND', Buffer.alloc(0))]),
  )
}

const plain = (color: Color): Color[] => Array.from({ length: 64 }, () => color)

test('all five png filters are undone', () => {
  const read = pixels(
    filtered([
      [0, 10, 20, 30, 255, 40, 50, 60, 255], // as is
      [1, 10, 20, 30, 255, 30, 30, 30, 0], // from the left
      [2, 1, 1, 1, 0, 1, 1, 1, 0], // from above
      [3, 5, 5, 5, 128, 5, 5, 5, 0], // from the average of both
      [4, 1, 1, 1, 0, 1, 1, 1, 0], // from whichever of the three neighbours is nearest
    ]),
  )
  const rows = [
    [10, 20, 30, 40, 50, 60],
    [10, 20, 30, 40, 50, 60],
    [11, 21, 31, 41, 51, 61],
    [10, 15, 20, 30, 38, 45],
  ]
  assert.deepEqual(read.slice(0, 8).flat(), rows.flat())
  assert.deepEqual(read[8], [11, 16, 21])
  assert.equal(read.length, 10)
})

test('a written png reads back the same', () => {
  const colors = Array.from({ length: 16 }, (_, i): Color => [i * 16, 255 - i * 16, (i * 37) % 256])
  assert.deepEqual(pixels(png(colors)), colors)
})

test('a glow spreads its colours and keeps even ones even', () => {
  const dark = plain([20, 30, 60])
  const same = glow(dark, 2)
  assert.equal(new Set(same.map(String)).size, 1)
  const spot = glow(
    dark.map((color, i) => (i === 27 ? [255, 40, 40] : color)),
    1.5,
  )
  const red = (at: number) => spot[at]?.[0] ?? 0
  assert.ok(red(27) > red(29) && red(29) > red(31), 'brightest in the middle, less further out')
})

test('no glow is too bright to read on, not even from a white cover', () => {
  for (const color of [...glow(plain([255, 255, 255]), 2), ...glow(plain([255, 250, 60]), 2)]) assert.ok(luminance(color) <= BRIGHTEST, `${color}`)
})

test('black throws no light, the colours next to it do', () => {
  const night = plain([0, 0, 0]).map((color, i): Color => (i === 27 ? [40, 90, 255] : color))
  for (const [red, , blue] of glow(night, 2)) assert.ok(blue > 100 && blue > red * 2, `${red} ${blue}`)
  assert.ok(glow(plain([0, 0, 0]), 2).every((color) => color.every((channel) => channel >= 0 && channel <= 255)))
})

test('an accent keeps the hue, and can be seen on every surface', () => {
  const [red, green, blue] = accent([...plain([10, 20, 90]), ...plain([80, 80, 80])])
  assert.ok(blue > red && blue > green)
  assert.deepEqual(accent(plain([90, 90, 92])), [237, 237, 239])
  for (const { title, accent: hex } of songs) {
    const color = (hex.match(/\w\w/g) ?? []).map((pair) => Number.parseInt(pair, 16)) as Color
    // on the active surface, the lightest there is
    assert.ok((luminance(color) + 0.05) / (luminance([46, 46, 51]) + 0.05) >= 4.5, `${title} ${hex}`)
  }
})

test('a still picture and its jpeg noise is no moving video', () => {
  const still = plain([120, 80, 40])
  assert.equal(moves([still, still.map(([r, g, b]): Color => [r + 2, g - 2, b + 1]), still]), false)
  assert.equal(moves([still, still, plain([40, 80, 160])]), true)
})

test('every song has its cover and its glow, and no cover is left over', () => {
  for (const { title, youtube, glow: picture } of songs) {
    assert.ok(existsSync(new URL(`covers/${youtube}.avif`, folder)), title)
    assert.match(picture, /^data:image\/webp;base64,[\w+/=]{100,1600}$/, title)
  }
  assert.equal(readdirSync(new URL('covers', folder)).length, songs.length)
})

import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { deflateSync } from 'node:zlib'
import songs from '@me/songs.json'
import { accent, BRIGHTEST, type Color, glow, levels, luminance, moves, pitches, pixels, png, punches } from '../scripts/covers'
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
    assert.ok((luminance(color) + 0.05) / (luminance([40, 40, 45]) + 0.05) >= 4.5, `${title} ${hex}`)
  }
})

test('a still picture and its jpeg noise is no moving video', () => {
  const still = plain([120, 80, 40])
  assert.equal(moves([still, still.map(([r, g, b]): Color => [r + 2, g - 2, b + 1]), still]), false)
  assert.equal(moves([still, still, plain([40, 80, 160])]), true)
})

test('every song has its file, its cover and its glow, and none is left over', () => {
  for (const { title, id, moves: moving, glow: picture } of songs) {
    assert.equal(existsSync(new URL(`stills/${id}.avif`, folder)), moving, title)
    assert.ok(existsSync(new URL(`covers/${id}.avif`, folder)), title)
    // the most Cloudflare serves as one file
    assert.ok(statSync(new URL(`tracks/${id}.mp4`, folder)).size <= 25 * 1024 * 1024, title)
    assert.match(picture, /^data:image\/webp;base64,[\w+/=]{100,1600}$/, title)
  }
  for (const dir of ['beats', 'covers', 'large']) assert.equal(readdirSync(new URL(dir, folder)).length, songs.length, dir)
  assert.equal(readdirSync(new URL('tracks', folder)).filter((name) => name.endsWith('.mp4')).length, songs.length)
})

test('a kick stands out of a bass that only holds its note, and silence moves nothing', () => {
  const song = new Float32Array(100 * 10).fill(0.1)
  song.fill(0.9, 500, 510)
  const hits = punches(song, 10)
  assert.equal(hits.length, 100)
  assert.equal(hits[50], 255)
  assert.ok((hits[40] ?? 255) < 80, `${hits[40]}`)
  assert.ok(punches(new Float32Array(1000), 10).every((hit) => hit === 0))
})

test('a range is heard when it is loud for that song, and a higher sound reads higher', () => {
  const song = new Float32Array(1000).map((_, i) => (i < 500 ? 0.1 : 0.8) * (i % 2 ? 1 : -1))
  const heard = levels(song, 10)
  assert.deepEqual([heard[0], heard[99]], [0, 255])
  const rising = new Float32Array(1000).map((_, i) => Math.sin(i * (i < 500 ? 0.2 : 2)))
  const pitch = pitches(rising, 100)
  assert.ok((pitch[0] ?? 255) < 40 && (pitch[9] ?? 0) > 215, `${pitch}`)
  assert.ok(levels(new Float32Array(100), 10).every((one) => one === 0))
})

test('every song is cut into short files that add up to the whole of it', () => {
  for (const { title, id, parts, seconds } of songs) {
    const tracks = new URL('tracks/', folder)
    const names = readdirSync(tracks)
      .filter((name) => name.startsWith(`${id}.`) && name.endsWith('.m4s'))
      .sort()
    // the head and then one file for each start
    assert.equal(names.length, parts.length + 1, title)
    const files = names.map((name) => readFileSync(new URL(name, tracks)))
    const whole = readFileSync(new URL(`${id}.mp4`, tracks))
    const joined = Buffer.concat(files)
    assert.ok(joined.equals(whole.subarray(0, joined.length)), title)
    for (const [i, file] of files.slice(1).entries()) assert.equal(file.toString('latin1', 4, 8), 'moof', `${title} ${i}`)
    // none so long that ten seconds ahead would mean much more
    parts.forEach((at, i) => {
      const next = parts[i + 1] ?? seconds
      assert.ok(i === 0 ? at === 0 && next < 7 : next - at > 0 && next - at < 7, `${title} ${i} at ${at}`)
    })
  }
})

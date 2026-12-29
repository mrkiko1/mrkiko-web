import { crc32, deflateSync, inflateSync } from 'node:zlib'

export type Color = [red: number, green: number, blue: number]

type Encoded = { bytes(): Promise<Uint8Array> }
declare const Bun: { Image: new (file: Uint8Array) => { resize(width: number, height: number): Picture } & Picture }
type Picture = { png(): Encoded; webp(options: { quality: number }): Encoded; avif(options: { quality: number }): Encoded }

/** The pixels of a small RGBA png, which is what Bun writes. */
export function pixels(png: Uint8Array): Color[] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const width = view.getUint32(16)
  const [depth, kind] = [png[24], png[25]]
  if (depth !== 8 || (kind !== 6 && kind !== 2)) throw new Error(`Expected an 8 bit colour png, got ${depth} bit of kind ${kind}`)
  const parts: Uint8Array[] = []
  for (let at = 8; at < png.length; at += view.getUint32(at) + 12)
    if (String.fromCharCode(...png.subarray(at + 4, at + 8)) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + view.getUint32(at)))
  const data = inflateSync(Buffer.concat(parts))

  const size = kind === 6 ? 4 : 3
  const line = width * size + 1
  const out: Color[] = []
  let above = new Uint8Array(line)
  for (let start = 0; start < data.length; start += line) {
    const row = new Uint8Array(line)
    for (let i = 1; i < line; i++) {
      const left = i > size ? (row[i - size] ?? 0) : 0
      const up = above[i] ?? 0
      const corner = i > size ? (above[i - size] ?? 0) : 0
      const [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)]
      const nearest = a <= b && a <= c ? left : b <= c ? up : corner
      const guess = [0, left, up, (left + up) >> 1, nearest][data[start] ?? 0] ?? 0
      row[i] = (data[start + i] ?? 0) + guess
    }
    for (let i = 1; i < line; i += size) out.push([row[i] ?? 0, row[i + 1] ?? 0, row[i + 2] ?? 0])
    above = row
  }
  return out
}

/** A square picture as a png, the simplest file there is. */
export function png(colors: Color[]): Uint8Array {
  const side = Math.sqrt(colors.length)
  const chunk = (name: string, data: Uint8Array) => {
    const body = Buffer.concat([Buffer.from(name), data])
    const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)]
    length.writeUInt32BE(data.length)
    check.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, check])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(side, 0)
  head.writeUInt32BE(side, 4)
  head.set([8, 2, 0, 0, 0], 8)
  const rows = Array.from({ length: side }, (_, y) => [0, ...colors.slice(y * side, (y + 1) * side).flat()])
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return new Uint8Array(Buffer.concat([signature, chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from(rows.flat()))), chunk('IEND', Buffer.alloc(0))]))
}

/** How bright a colour looks, from 0 to 1, the way contrast is measured. */
export function luminance(color: Color) {
  const [red = 0, green = 0, blue = 0] = color.map((channel) => (channel <= 10.31 ? channel / 3294.6 : ((channel / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

// any brighter and small text in front of the light gets hard to read
export const BRIGHTEST = 0.42

/** How much a colour counts when light is mixed: vivid ones a lot, black next to nothing, because black shines on nobody. */
function shine([red, green, blue]: Color) {
  const [most, least] = [Math.max(red, green, blue) / 255, Math.min(red, green, blue) / 255]
  return 0.01 + most ** 2 * (0.25 + most - least)
}

/** The light a square picture throws: its colours blurred into each other, richer than before, never dark and never too bright. */
export function glow(colors: Color[], spread: number): Color[] {
  const side = Math.sqrt(colors.length)
  const reach = Math.ceil(spread * 3)
  const weights = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * spread ** 2)))
  const inside = (at: number) => Math.min(side - 1, Math.max(0, at))
  // first along the rows, then along the columns
  const pass = (from: number[][], down: boolean) =>
    from.map((_, i) => {
      const [x, y] = [i % side, Math.floor(i / side)]
      const sum = [0, 0, 0, 0]
      weights.forEach((weight, k) => {
        const near = from[down ? inside(y + k - reach) * side + x : y * side + inside(x + k - reach)] ?? sum
        for (const at of sum.keys()) sum[at] = (sum[at] ?? 0) + (near[at] ?? 0) * weight
      })
      return sum
    })
  // the last number is how much light there is, the first three are divided by it again
  const lit = colors.map((color) => [...color.map((channel) => channel * shine(color)), shine(color)])
  return pass(pass(lit, false), true).map(([red = 0, green = 0, blue = 0, amount = 1]) => {
    const color: Color = [red / amount, green / amount, blue / amount]
    const grey = (color[0] + color[1] + color[2]) / 3
    const rich = color.map((channel) => Math.max(0, grey + (channel - grey) * 1.4))
    const most = Math.max(...rich, 1)
    let out = rich.map((channel) => (channel / most) * Math.min(235, 120 + most * 0.5)) as Color
    while (luminance(out) > BRIGHTEST) out = out.map((channel) => channel * 0.98) as Color
    return out.map(Math.floor) as Color
  })
}

/** The one colour that stands for a cover: its strongest hue, light enough to be seen on the lightest surface. */
export function accent(colors: Color[]): Color {
  // how much of each hue there is, in 24 steps round the wheel: red, green, blue and their weight
  const hues = Array.from({ length: 24 }, () => [0, 0, 0, 0])
  for (const color of colors) {
    const [red, green, blue] = color
    const most = Math.max(...color)
    const vivid = most - Math.min(...color)
    if (vivid < 24) continue
    const sixth = most === red ? (green - blue) / vivid + 6 : most === green ? (blue - red) / vivid + 2 : (red - green) / vivid + 4
    const weight = (vivid / 255) ** 1.5 * (most / 255)
    const sum = hues[Math.floor((sixth % 6) * 4) % 24] ?? []
    for (const at of [0, 1, 2]) sum[at] = (sum[at] ?? 0) + (color[at] ?? 0) * weight
    sum[3] = (sum[3] ?? 0) + weight
  }
  const best = hues.reduce((top, one) => ((one[3] ?? 0) > (top[3] ?? 0) ? one : top))
  // a grey cover gets the page's own light grey
  if ((best[3] ?? 0) < colors.length * 0.002) return [237, 237, 239]
  const most = Math.max(...best.slice(0, 3))
  let out = best.slice(0, 3).map((channel) => (channel / most) * 240) as Color
  while (luminance(out) < 0.36) out = out.map((channel) => channel + (255 - channel) * 0.04) as Color
  return out.map(Math.round) as Color
}

/** Whether a video moves: three stills from its quarter, its half and its three quarters aren't the same picture. */
export function moves(stills: Color[][]) {
  const [first = [], ...later] = stills
  const apart = (other: Color[]) =>
    first.reduce((sum, color, i) => sum + color.reduce((all, channel, k) => all + Math.abs(channel - (other[i]?.[k] ?? 0)), 0), 0)
  // jpegs of the same frame differ by a level or two
  return later.some((other) => apart(other) / (first.length * 3) > 6)
}

/** A picture's colours on a small grid, whatever its size and format. */
export const sample = async (picture: Uint8Array, side: number) => pixels(await new Bun.Image(picture).resize(side, side).png().bytes())

// the glow is this many points wide and tall
const GLOW = 48

/** A cover as the site needs it: a sharp one for the frame, and its glow, small enough to sit in the page itself. */
export async function prepare(cover: Uint8Array) {
  const small = await sample(cover, GLOW)
  const soft = await new Bun.Image(png(glow(small, GLOW / 14))).webp({ quality: 90 }).bytes()
  return {
    // 200px on the page: clear there, and no larger
    sharp: await new Bun.Image(cover).resize(300, 300).avif({ quality: 65 }).bytes(),
    // only fetched when somebody expands the player
    large: await new Bun.Image(cover).resize(640, 640).avif({ quality: 55 }).bytes(),
    accent: `#${accent(small)
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')}`,
    glow: `data:image/webp;base64,${Buffer.from(soft).toString('base64')}`,
  }
}

const slices = (samples: Float32Array, each: number) =>
  Array.from({ length: Math.floor(samples.length / each) }, (_, i) => samples.subarray(i * each, (i + 1) * each))
const loudness = (part: Float32Array) => Math.sqrt(part.reduce((sum, sample) => sum + sample * sample, 0) / part.length)
/** The value that only this share of them stays under. */
const rank = (all: number[], share: number) => [...all].sort((a, b) => a - b)[Math.floor(all.length * share)] ?? 0
const byte = (share: number) => Math.round(255 * Math.min(1, Math.max(0, share)))

// everything is measured against the song itself, so a quiet one moves the light as much as a loud one

/**
 * How hard the bass hits, from 0 to 255, once for every `each` samples of a song with only its low end left. A kick that
 * jumps out of what came just before scores high; a bass that only holds its note stays low.
 */
export function punches(samples: Float32Array, each: number): Uint8Array {
  const loud = slices(samples, each).map(loudness)
  const jumps = loud.map((level, i) => {
    const before = loud.slice(Math.max(0, i - 12), i)
    return Math.max(0, level - (before.reduce((sum, one) => sum + one, 0) / (before.length || 1)) * 1.1)
  })
  const [jump, level] = [rank(jumps, 0.97) || 1, rank(loud, 0.97) || 1]
  return Uint8Array.from(loud, (one, i) => byte(Math.max((jumps[i] ?? 0) / jump, (0.25 * one) / level)))
}

/** How loud one range of a song is, from 0 to 255, its usual murmur counting as nothing. */
export function levels(samples: Float32Array, each: number): Uint8Array {
  const loud = slices(samples, each).map(loudness)
  const [floor, most] = [rank(loud, 0.2), rank(loud, 0.97)]
  return Uint8Array.from(loud, (one) => byte((one - floor) / (most - floor || 1)))
}

/** How high a song sounds, from 0 to 255: how often its wave crosses the middle. */
export function pitches(samples: Float32Array, each: number): Uint8Array {
  const crossings = slices(samples, each).map((part) => part.reduce((sum, sample, i) => sum + (i && sample * (part[i - 1] ?? 0) < 0 ? 1 : 0), 0))
  const [low, high] = [rank(crossings, 0.1), rank(crossings, 0.9)]
  return Uint8Array.from(crossings, (one) => byte((one - low) / (high - low || 1)))
}

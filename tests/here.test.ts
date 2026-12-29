import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { local } from '../src/clock'
import { choose, chosen } from '../src/here/choice'
import { createGlide, createPath, createTrail, SLACK } from '../src/here/path'
import { placeOf, pointOf } from '../src/here/places'
import { read } from '../src/here/pointers'
import { bundle, EVERY, length, type Note, POINTS, shorten, unbundle, write } from '../src/here/wire'
import { piece } from '../worker/piece'
import { calm, MOST, networks, PER_AREA, PER_LINE } from '../worker/room'

const site = 'http://localhost:5173'
const port = 4471
type Said = { you?: number; count?: number; gone?: number[]; heard?: [number, Note][] }

/** A note whose path runs across one part of the page. */
const note = (path: number, part = 3): Uint8Array<ArrayBuffer> =>
  write({ spot: { part, x: 0.5, y: 0.25 }, path: Array.from({ length: path }, (_, i) => ({ part, x: i / 8, y: 0.5 })), away: false })

// the real Worker in Cloudflare's own runtime
const args = [
  '--port',
  `${port}`,
  '--inspector-port',
  '0',
  '--var',
  `ORIGIN:${site}`,
  '--persist-to',
  'node_modules/.here-test',
  '--show-interactive-dev-session=false',
]
const worker = spawn('node', ['node_modules/wrangler/bin/wrangler.js', 'dev', ...args], { stdio: 'ignore' })
process.on('exit', () => worker.kill())
for (let tries = 0; ; tries++) {
  const up = await fetch(`http://localhost:${port}/here`).then(
    () => true,
    () => false,
  )
  if (up) break
  if (tries > 200) throw new Error('The Worker did not start')
  await new Promise((resolve) => setTimeout(resolve, 100))
}
after(() => worker.kill())

// somewhere else on every run, because the local limits outlive one
let visitors = Math.floor(Math.random() * 2 ** 22)
/** An address nobody else has, in a network of its own. */
const elsewhere = () => `${(++visitors >> 16) + 1}.${(visitors >> 8) & 255}.${visitors & 255}.1`
/** The first three groups of an IPv6 area nobody else has. */
const elsewhere6 = () => `2001:db8:${(++visitors & 0xffff).toString(16)}`

/** Connects like a page does, and collects what it is told. Only here can a visitor pick the address, Cloudflare sets it itself. */
async function visit(address = elsewhere(), origin = site) {
  const said: Said[] = []
  const socket = new WebSocket(`ws://localhost:${port}/here`, { headers: { origin, 'cf-connecting-ip': address } } as unknown as string[])
  socket.binaryType = 'arraybuffer'
  socket.addEventListener('message', ({ data }) => said.push(data instanceof ArrayBuffer ? { heard: unbundle(data) } : JSON.parse(String(data))))
  const closed = new Promise<number>((resolve) => socket.addEventListener('close', (event) => resolve(event.code)))
  const open = await new Promise<boolean>((resolve) => {
    socket.addEventListener('open', () => resolve(true))
    socket.addEventListener('close', () => resolve(false))
  })
  return { socket, said, closed, open }
}
/** Waits for a state instead of a time. */
async function until(true_: () => boolean, what: string) {
  for (let i = 0; i < 300; i++) {
    if (true_()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  assert.fail(`never happened: ${what}`)
}

test('visitors see each other move, and see each other leave', async () => {
  const [a, b] = await Promise.all([visit(), visit()])
  await until(() => a.said.findLast(({ count }) => count)?.count === 2 && b.said.findLast(({ count }) => count)?.count === 2, 'both count two')
  const id = a.said.find(({ you }) => you)?.you
  a.socket.send(note(4))
  const from = (visitor: typeof a) => visitor.said.flatMap(({ heard = [] }) => heard).filter(([who]) => who === id)
  await until(() => from(b).length > 0, 'b sees a')
  assert.deepEqual(
    from(b)[0]?.[1].path.map(({ x }) => x),
    [0, 0.125, 0.25, 0.375],
  )
  // somebody who comes later is told where a is, once it has settled too
  const early = await visit()
  await until(() => from(early).length === 1, 'c sees a at once')
  assert.equal(from(early)[0]?.[1].path[0]?.x, 0.375)
  early.socket.close()
  await early.closed
  await new Promise((resolve) => setTimeout(resolve, 1700))
  const late = await visit()
  await until(() => from(late).length === 1, 'd still sees a')
  late.socket.close()
  await late.closed
  a.socket.close()
  await until(() => b.said.some(({ gone, count }) => gone?.includes(id ?? -1) && count === 1), 'b sees a leave')
  b.socket.close()
  await b.closed
})

test('other sites, flooders and nonsense are thrown out, and the others stay', async () => {
  for (const origin of ['https://evil.example', 'http://localhost:1', 'null', '']) assert.equal((await visit(elsewhere(), origin)).open, false, origin)
  const calm = await visit()
  const odd = [
    'hello',
    '9'.repeat(5000),
    new Uint8Array(0),
    new Uint8Array(5000),
    note(4).slice(0, -1),
    new Uint8Array([21, 0, 0, 0]),
    new Uint8Array([0, 255, 0, 0]),
    new Uint8Array([0x40, 0, 0, 0]),
  ]
  for (const bad of odd) {
    const visitor = await visit()
    visitor.socket.send(bad)
    assert.equal(await visitor.closed, 1008, String(bad).slice(0, 20))
  }
  const flood = await visit()
  for (let i = 0; i < 200; i++) flood.socket.send(note(i % 8))
  assert.equal(await flood.closed, 1008)
  assert.equal(calm.socket.readyState, WebSocket.OPEN)
  await until(() => calm.said.findLast(({ count }) => count)?.count === 1, 'only the calm one is left')
  calm.socket.close()
  await calm.closed
})

test('nobody can make the room broadcast more often than its beat', async () => {
  const listener = await visit()
  const loud = await Promise.all(Array.from({ length: 6 }, () => visit()))
  await until(() => listener.said.findLast(({ count }) => count)?.count === 7, 'all are in')
  const from = listener.said.length
  const began = performance.now()
  // each of them speaks as fast as it can without being thrown out
  for (let round = 0; round < 5; round++) {
    for (const { socket } of loud) socket.send(note(round + 1))
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  const last = () => listener.said.slice(from).flatMap(({ heard = [] }) => heard)
  const who = new Set(loud.map(({ said }) => said.find(({ you }) => you)?.you))
  await until(() => [...who].every((id) => last().some(([from_, { path }]) => from_ === id && path.length === 5)), 'the newest word of everybody arrives')
  const beats = listener.said.slice(from).filter(({ heard }) => heard).length
  const most = Math.ceil((performance.now() - began) / 200) + 1
  assert.ok(beats <= most, `${beats} broadcasts for 30 messages, at most ${most} are fine`)
  for (const { socket, closed } of [listener, ...loud]) {
    socket.close()
    await closed
  }
})

test('coming and going is told with the beat too', async () => {
  const listener = await visit()
  const from = listener.said.length
  const began = performance.now()
  const spoke: (number | undefined)[] = []
  const silent = new Set<number | undefined>()
  for (let round = 0; round < 6; round++) {
    const group = await Promise.all(Array.from({ length: 10 }, () => visit()))
    await until(() => group.every(({ said }) => said.some(({ you }) => you !== undefined)), 'all have a number')
    const [first, ...others] = group.map(({ said }) => said.find(({ you }) => you !== undefined)?.you)
    group[0]?.socket.send(note(2))
    spoke.push(first)
    for (const id of others) silent.add(id)
    await until(() => listener.said.some(({ heard }) => heard?.some(([id]) => id === spoke.at(-1))), 'it is heard')
    for (const { socket } of group) socket.close()
    await Promise.all(group.map(({ closed }) => closed))
  }
  const gone = () => listener.said.flatMap(({ gone = [] }) => gone)
  await until(() => spoke.every((id) => gone().includes(id ?? -1)) && listener.said.findLast(({ count }) => count)?.count === 1, 'all are gone')
  // those who never spoke were never shown, so nobody is told about them
  assert.equal(gone().filter((id) => silent.has(id)).length, 0)
  const told = listener.said.slice(from).filter(({ count }) => count).length
  const most = Math.ceil((performance.now() - began) / 200) + 1
  assert.ok(told <= most, `${told} broadcasts for 120 comings and goings, at most ${most} are fine`)
  listener.socket.close()
  await listener.closed
})

/** Everybody at once, and how many of them got in. */
async function crowd(addresses: string[]) {
  const all = await Promise.all(addresses.map((address) => visit(address)))
  const leave = async () => {
    for (const { socket } of all) socket.close()
    await Promise.all(all.map(({ closed }) => closed))
  }
  return { inside: all.filter(({ open }) => open).length, leave }
}

test('one line gets only so many places, and gets them back', async () => {
  const address = elsewhere()
  const many = await crowd(Array.from({ length: PER_LINE + 4 }, () => address))
  assert.equal(many.inside, PER_LINE)
  await many.leave()
  const again = await crowd([address])
  assert.equal(again.inside, 1)
  await again.leave()
})

test('an IPv6 line is one line, whichever of its addresses it uses', async () => {
  const area = elsewhere6()
  const many = await crowd(Array.from({ length: PER_LINE + 4 }, (_, i) => `${area}:1::${(i + 1).toString(16)}`))
  assert.equal(many.inside, PER_LINE)
  const next = await crowd([`${area}:2::1`])
  assert.equal(next.inside, 1)
  await Promise.all([many.leave(), next.leave()])
})

test('a whole rented network cannot fill the room', async () => {
  const area = elsewhere6()
  const lines = Array.from({ length: PER_AREA + 10 }, (_, i) => `${area}:${i.toString(16)}::1`)
  const many = await crowd(lines)
  assert.equal(many.inside, PER_AREA)
  const visitor = await crowd([elsewhere()])
  assert.equal(visitor.inside, 1)
  await Promise.all([many.leave(), visitor.leave()])
  assert.ok(PER_AREA * 5 < MOST)
})

test('an address belongs to its line and its area, however it is written', () => {
  assert.deepEqual(networks('203.0.113.9'), ['203.0.113.9', '203.0.113.*'])
  for (const same of ['2001:db8:0:1::5', '2001:0db8:0000:0001:0:0:0:5', '2001:DB8:0:1:ffff::', '2001:db8::1:2:3:4:5'])
    assert.deepEqual(networks(same), ['2001:db8:0:1::/64', '2001:db8:0::/48'], same)
  assert.deepEqual(networks('::1'), ['0:0:0:0::/64', '0:0:0::/48'])
})

test('a line that keeps coming back has to wait, and nobody else does', async () => {
  const address = elsewhere()
  const { limit } = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')).ratelimits[0].simple
  let refused = 0
  // a minute may end in between, so more than two of them allow
  for (let left = limit * 2 + 10; left > 0 && !refused; left -= 10) {
    const some = await crowd(Array.from({ length: 10 }, () => address))
    refused += 10 - some.inside
    await some.leave()
  }
  assert.ok(refused > 0)
  const other = await crowd([elsewhere()])
  assert.equal(other.inside, 1)
  await other.leave()
})

test('a page may speak at its own pace for ever, and nobody much faster', () => {
  const thrownAfter = (gaps: (i: number) => number) => {
    let pace: Parameters<typeof calm>[0]
    for (let i = 0, now = 0; i < 2000; now += gaps(i++)) {
      const next = calm(pace, now)
      if (!next) return i
      pace = next
    }
    return Number.POSITIVE_INFINITY
  }
  assert.equal(
    thrownAfter(() => EVERY),
    Number.POSITIVE_INFINITY,
  )
  // a slow network holds four back and hands them over at once
  assert.equal(
    thrownAfter((i) => (i % 4 ? 0 : EVERY * 4)),
    Number.POSITIVE_INFINITY,
  )
  assert.ok(thrownAfter(() => 0) < 10)
  assert.ok(thrownAfter(() => 400) < 30)
})

test('files come with their headers, and nothing else answers', async () => {
  const page = await fetch(`http://localhost:${port}/`)
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(page.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/)
  const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  assert.match((await fetch(`http://localhost:${port}${script}`)).headers.get('cache-control') ?? '', /immutable/)
  const nothing = await fetch(`http://localhost:${port}/nope`)
  assert.equal(nothing.status, 404)
  assert.match(await nothing.text(), /Nothing here/)
  const here = await fetch(`http://localhost:${port}/here`)
  assert.equal(here.status, 426)
  for (const answer of [page, nothing, here]) assert.equal(answer.headers.get('x-content-type-options'), 'nosniff', answer.url)
})

test('the page runs its own scripts and nothing that was slipped in', async () => {
  const page = await fetch(`http://localhost:${port}/`)
  const html = await page.text()
  const policy = new Map((page.headers.get('content-security-policy') ?? '').split('; ').map((rule) => [rule.split(' ')[0], rule.split(' ').slice(1)]))
  assert.deepEqual(policy.get('default-src'), ["'none'"])
  for (const closed of ['base-uri', 'form-action', 'frame-ancestors']) assert.deepEqual(policy.get(closed), ["'none'"], closed)
  const own = [...html.matchAll(/<script>(.*?)<\/script>/gs)].map(([, code = '']) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
  assert.equal(own.length, 1)
  assert.deepEqual(policy.get('script-src'), ["'self'", ...own])
  // no wildcard, no plain http and nothing that lets words become code
  for (const [rule, sources = []] of policy)
    for (const source of sources)
      assert.ok(!/\*|^http:|unsafe-eval/.test(source) && (source !== "'unsafe-inline'" || rule === 'style-src-attr'), `${rule} ${source}`)
  assert.match(page.headers.get('permissions-policy') ?? '', /camera=\(\)/)
  assert.equal(page.headers.get('cross-origin-opener-policy'), 'same-origin')
})

test('a deploy with its own settings has everything the Worker needs', () => {
  const own = new URL('../me/wrangler.jsonc', import.meta.url)
  if (!existsSync(own)) return
  const read = (file: URL) => JSON.parse(readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, ''))
  const [mine, example] = [read(own), read(new URL('../wrangler.jsonc', import.meta.url))]
  for (const key of ['compatibility_date', 'durable_objects', 'migrations', 'ratelimits']) assert.deepEqual(mine[key], example[key], key)
  assert.deepEqual({ ...mine.assets, directory: '' }, { ...example.assets, directory: '' })
})

test('words are read strictly', () => {
  assert.deepEqual(read('{"count":-1,"you":7,"gone":"x"}'), { you: 7, count: undefined, gone: [] })
  assert.deepEqual(read('{"gone":[4,"5",-6,7.5,null,8]}').gone, [4, 8])
  for (const odd of ['nope', 'null', '[]', '5']) assert.equal(read(odd).count, undefined)
})

test('a note survives the trip, and nonsense never becomes one', () => {
  const said: Note = {
    spot: { part: 5, x: 0.5, y: 0.75 },
    path: [
      { part: 2, x: -0.25, y: 1.5 },
      { part: 63, x: 0, y: 3.9 },
    ],
    away: true,
  }
  const [first] = unbundle(
    bundle(
      new Map([
        [4_000_000_000, write(said)],
        [1, note(8)],
      ]),
    ).buffer,
  )
  assert.equal(first?.[0], 4_000_000_000)
  assert.deepEqual(
    { ...first?.[1], path: first?.[1].path.map(({ part, x, y }) => [part, +x.toFixed(3), +y.toFixed(3)]) },
    {
      ...said,
      path: [
        [2, -0.25, 1.5],
        [63, 0, 3.9],
      ],
    },
  )
  assert.equal(shorten(note(8)).length, 9)
  assert.equal(shorten(note(0)).length, 4)
  // whatever bytes somebody sends, reading them ends and gives sane places
  for (let seed = 1; seed < 400; seed++) {
    const bytes = Uint8Array.from({ length: seed % 70 }, (_, i) => (seed * 7919 + i * i * 31) % 256)
    assert.ok(length(bytes) <= bytes.length)
    for (const [, { path, spot }] of unbundle(bytes.buffer))
      for (const { part, x, y } of [...path, spot]) assert.ok(part < 255 && Math.abs(x) <= 4 && Math.abs(y) <= 4)
  }
})

test('a second of movement is small, and a full room stays under what Cloudflare can take', () => {
  assert.equal(note(POINTS).length, 104)
  assert.ok((MOST * 1000) / EVERY <= 1000)
})

test('a place means the same thing on a wide and a narrow screen', () => {
  const box = (left: number, top: number, width: number, height: number, text = false) => ({ left, top, width, height, text })
  // a card with its cover, its title, its slider and two buttons, once side by side and once stacked
  const wide = [
    box(220, 260, 840, 224),
    box(232, 272, 200, 200),
    box(448, 272, 560, 28, true),
    box(448, 372, 600, 32),
    box(660, 424, 48, 48),
    box(724, 420, 56, 56),
  ]
  const narrow = [
    box(24, 260, 708, 394),
    box(278, 272, 200, 200),
    box(36, 484, 650, 28, true),
    box(36, 540, 684, 32),
    box(290, 592, 48, 48),
    box(350, 588, 56, 56),
  ]
  const there = (x: number, y: number) => pointOf(narrow, placeOf(wide, x, y))
  // the middle of the play button, a quarter into the slider, 90px into the title, the cover's corner
  assert.deepEqual(there(752, 448), { x: 378, y: 616 })
  assert.deepEqual(there(598, 388), { x: 207, y: 556 })
  assert.deepEqual(there(538, 286), { x: 126, y: 498 })
  assert.deepEqual(there(232, 272), { x: 278, y: 272 })
  // just beside a button it stays just beside it
  assert.deepEqual(there(790, 448), { x: 416, y: 616 })
  // on the same screen nothing moves at all, wherever it is
  for (let x = 0; x < 1280; x += 37)
    for (let y = 0; y < 760; y += 29) {
      const back = pointOf(wide, placeOf(wide, x, y))
      assert.ok(Math.hypot(back.x - x, back.y - y) < 1e-6, `${x},${y} became ${back.x},${back.y}`)
    }
  // what a screen doesn't show falls back to what comes before it
  assert.deepEqual(pointOf([wide[0] ?? null, null], { part: 1, x: 0, y: 0 }), { x: 220, y: 260 })
  assert.deepEqual(pointOf([], { part: 3, x: 1, y: 1 }), { x: 0, y: 0 })
  assert.deepEqual(placeOf([null], 5, 5), { part: 0, x: 0, y: 0 })
})

/** Plays bundles of a path to a page at 60 frames a second, each arriving up to 250 ms late, and returns where the pointer is drawn. */
function watch(real: (t: number) => { x: number; y: number }, seconds: number) {
  const [path, glide] = [createPath(), createGlide()]
  const step = EVERY / POINTS
  const arrivals = Array.from({ length: seconds }, (_, n) => ({ sent: (n + 1) * EVERY, at: (n + 1) * EVERY + ((n * 97) % 251) }))
  const drawn: { t: number; x: number; y: number }[] = []
  for (let now = 0, next = 0; now < seconds * 1000 + 4000; now += 1000 / 60) {
    for (; next < arrivals.length && (arrivals[next]?.at ?? 0) <= now; next++) {
      const sent = arrivals[next]?.sent ?? 0
      const places = Array.from({ length: POINTS }, (_, k) => real(sent - step * (POINTS - 1 - k)))
      if (!next) glide.jump(places[0] ?? { x: 0, y: 0 })
      path.add(places, now, step)
    }
    if (next) drawn.push({ t: now, ...glide.step(path.at(now, EVERY), 1 / 60) })
  }
  return drawn
}
const speeds = (drawn: { x: number; y: number }[]) => drawn.slice(1).map(({ x, y }, i) => Math.hypot(x - (drawn[i]?.x ?? 0), y - (drawn[i]?.y ?? 0)) * 60)

test('a pointer runs evenly along its real path, one bundle a second over an uneven network', () => {
  // somebody circles at 500 px a second
  const drawn = watch((t) => ({ x: 400 + 200 * Math.cos(t / 400), y: 300 + 200 * Math.sin(t / 400) }), 12).filter(({ t }) => t > 4000 && t < 12000)
  const all = speeds(drawn)
  assert.ok(Math.min(...all) > 380 && Math.max(...all) < 600, `${Math.min(...all).toFixed(0)} to ${Math.max(...all).toFixed(0)} px/s`)
  for (const { x, y } of drawn) assert.ok(Math.abs(Math.hypot(x - 400, y - 300) - 200) < 16, 'it stays on the circle')
  const turns = all.slice(1).map((speed, i) => Math.abs(speed - (all[i] ?? 0)))
  assert.ok(Math.max(...turns) < 40, `it never jerks, at most ${Math.max(...turns).toFixed(0)} px/s from one frame to the next`)
})

test('no mouse is too fast or too slow to be followed', () => {
  // from a lazy 30 times a second to a gaming mouse, and 120 Hz screens in between
  for (const every of [33, 16.7, 8.33, 7, 4, 1]) {
    const trail = createTrail()
    const took: { x: number; y: number }[] = []
    let next = EVERY
    for (let t = 0; t <= 3000; t += every) {
      for (; t >= next; next += EVERY) took.push(...trail.take(next, EVERY, POINTS))
      trail.add(t, t, 100 + 50 * Math.sin(t / 200))
    }
    assert.ok(took.length >= POINTS * 2)
    took.forEach(({ x, y }, i) => {
      const t = (i + 1) * (EVERY / POINTS)
      assert.ok(Math.abs(x - t) < every + 13, `every ${every} ms: at ${t} it says ${x.toFixed(0)}`)
      assert.ok(Math.abs(y - (100 + 50 * Math.sin(x / 200))) < 1.5, `every ${every} ms: off the path at ${t}`)
    })
  }
  assert.deepEqual(createTrail().take(0, EVERY, POINTS), [])
})

test('at a sudden stop it glides on the way it was going, slower and slower, to exactly where it stopped', () => {
  // 600 px a second to the right, then a dead stop at 1500
  const drawn = watch((t) => ({ x: Math.min(1500, t * 0.6), y: 40 }), 6)
  const all = speeds(drawn)
  const top = Math.max(...all)
  const stop = all.findLastIndex((speed) => speed > top * 0.9)
  const after = all.slice(stop)
  assert.ok(
    after.every((speed, i) => i === 0 || speed <= (after[i - 1] ?? 0) + 0.5),
    'it only gets slower',
  )
  const long = after.findIndex((speed) => speed < 6) / 60
  assert.ok(long > 0.6 && long < 1.6, `it glides for ${long.toFixed(2)} s`)
  assert.ok(
    drawn.every(({ x, y }) => x < 1501 && Math.abs(y - 40) < 0.01),
    'straight on, and never past the end',
  )
  assert.ok(Math.abs((drawn.at(-1)?.x ?? 0) - 1500) < 0.1)
})

test('everything is shown within two seconds', () => {
  const drawn = watch((t) => ({ x: t < 3000 ? 0 : 1000, y: 0 }), 6)
  const seen = drawn.find(({ x }) => x > 900)?.t ?? Number.POSITIVE_INFINITY
  assert.ok(seen - 3000 < 2000, `${seen - 3000} ms`)
  assert.ok(EVERY + SLACK < 2000)
})

test('a pointer that rested leaves without creeping', () => {
  const path = createPath()
  path.add([{ x: 0, y: 0 }], 0, EVERY)
  assert.deepEqual(path.at(4000, EVERY), { x: 0, y: 0, still: true })
  path.add(
    Array.from({ length: POINTS }, (_, i) => ({ x: i < 10 ? 0 : (i - 9) * 10, y: 0 })),
    9000,
    EVERY / POINTS,
  )
  assert.equal(path.at(9000 + SLACK + 300, EVERY).x, 0)
  assert.deepEqual(path.at(12000, EVERY), { x: 100, y: 0, still: true })
})

test('local time, summer and winter, and Discord knows better than the hour', () => {
  assert.deepEqual(local(new Date('2026-12-25T22:50:00Z'), 'Europe/Lisbon', 'offline'), { time: '22:50', night: true, guess: 'probably awake' })
  assert.equal(local(new Date('2026-07-01T22:00:00Z'), 'Europe/Lisbon', undefined).time, '23:00')
  assert.equal(local(new Date('2026-12-25T04:00:00Z'), 'Europe/Lisbon', undefined).guess, 'probably asleep')
  assert.equal(local(new Date('2026-12-25T04:00:00Z'), 'Europe/Lisbon', 'dnd').guess, "and I'm up")
})

test('films come in pieces, the way Safari asks for them', async () => {
  const code = await (await fetch(`http://localhost:${port}/`)).text()
  const script = await (await fetch(`http://localhost:${port}${code.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]}`)).text()
  const film = `http://localhost:${port}${script.match(/\/assets\/\w+\.hevc-[\w-]+\.mp4/)?.[0]}`
  const whole = new Uint8Array(await (await fetch(film)).arrayBuffer())
  const two = await fetch(film, { headers: { range: 'bytes=0-1' } })
  assert.equal(two.status, 206)
  assert.equal(two.headers.get('content-range'), `bytes 0-1/${whole.length}`)
  assert.match(two.headers.get('content-type') ?? '', /video\/mp4/)
  assert.match(two.headers.get('cache-control') ?? '', /immutable/)
  const middle = new Uint8Array(await (await fetch(film, { headers: { range: 'bytes=5000-90000' } })).arrayBuffer())
  assert.deepEqual(middle, whole.slice(5000, 90001))
  const end = new Uint8Array(await (await fetch(film, { headers: { range: `bytes=${whole.length - 10}-` } })).arrayBuffer())
  assert.deepEqual(end, whole.slice(-10))
  assert.equal((await fetch(film, { headers: { range: `bytes=${whole.length}-` } })).status, 416)
  assert.equal((await fetch(film, { method: 'POST' })).status, 405)
})

test('ranges are read strictly', () => {
  assert.deepEqual(piece('bytes=5-9', 100), { from: 5, to: 9 })
  assert.deepEqual(piece('bytes=5-999', 100), { from: 5, to: 99 })
  assert.deepEqual(piece('bytes=-10', 100), { from: 90, to: 99 })
  assert.deepEqual(piece('bytes=-500', 100), { from: 0, to: 99 })
  for (const odd of ['bytes=-', 'bytes=9-5', 'bytes=0-1,4-5', 'items=0-1', 'bytes=a-b', '']) assert.equal(piece(odd, 100), null, odd)
  for (const out of ['bytes=100-', 'bytes=-0']) assert.equal(piece(out, 100), 'outside', out)
})

test('an answer is remembered, and only a clear yes counts as one', () => {
  const kept = new Map<string, string>()
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }
  Object.assign(globalThis, { localStorage: storage })
  assert.equal(chosen(), null)
  for (const odd of ['', 'true', 'YES', '1']) {
    kept.set('cursors', odd)
    assert.equal(chosen(), null, odd)
  }
  choose('no')
  assert.deepEqual([chosen(), kept.get('cursors')], ['no', 'no'])
  choose('yes')
  assert.deepEqual([chosen(), kept.get('cursors')], ['yes', 'yes'])
  // a browser that refuses to remember still respects the answer until the page is closed
  const refuse = () => {
    throw new Error('refused')
  }
  Object.assign(globalThis, { localStorage: { getItem: refuse, setItem: refuse } })
  choose('no')
  assert.equal(chosen(), 'no')
})

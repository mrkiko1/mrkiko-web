import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { after, test } from 'node:test'
import { local } from '../src/clock'
import { read } from '../src/here/pointers'
import { piece } from '../worker/piece'
import { PER_ADDRESS, place } from '../worker/room'

const site = 'http://localhost:5173'
const port = 4471
type Said = { you?: number; count?: number; gone?: number; at?: number[][] }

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

/** Connects like a page does, and collects what it is told. */
async function visit(origin = site) {
  const said: Said[] = []
  const socket = new WebSocket(`ws://localhost:${port}/here`, { headers: { origin } } as unknown as string[])
  socket.addEventListener('message', (event) => said.push(JSON.parse(String(event.data))))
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
  a.socket.send('-120,640')
  await until(() => b.said.some(({ at }) => at?.some((one) => String(one) === `${id},-120,640`)), 'b sees a')
  a.socket.close()
  await until(() => b.said.some(({ gone, count }) => gone === id && count === 1), 'b sees a leave')
  b.socket.close()
  await b.closed
})

test('other sites, flooders and nonsense are thrown out, and the others stay', async () => {
  assert.equal((await visit('https://evil.example')).open, false)
  const calm = await visit()
  for (const bad of ['hello', '1,-5', '99999,1', '{"at":1}', '1,2,3', '9'.repeat(5000)]) {
    const visitor = await visit()
    visitor.socket.send(bad)
    assert.equal(await visitor.closed, 1008, bad.slice(0, 20))
  }
  const flood = await visit()
  for (let i = 0; i < 200; i++) flood.socket.send(`${i},1`)
  assert.equal(await flood.closed, 1008)
  assert.equal(calm.socket.readyState, WebSocket.OPEN)
  await until(() => calm.said.findLast(({ count }) => count)?.count === 1, 'only the calm one is left')
  calm.socket.close()
  await calm.closed
})

test('one address gets only so many places, and gets them back', async () => {
  const many = await Promise.all(Array.from({ length: PER_ADDRESS + 4 }, () => visit()))
  assert.equal(many.filter(({ open }) => open).length, PER_ADDRESS)
  for (const { socket } of many) socket.close()
  await Promise.all(many.map(({ closed }) => closed))
  const again = await visit()
  assert.equal(again.open, true)
  again.socket.close()
})

test('files come with their headers, and nothing else answers', async () => {
  const page = await fetch(`http://localhost:${port}/`)
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(page.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/)
  const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  assert.match((await fetch(`http://localhost:${port}${script}`)).headers.get('cache-control') ?? '', /immutable/)
  assert.equal((await fetch(`http://localhost:${port}/nope`)).status, 404)
  assert.equal((await fetch(`http://localhost:${port}/here`)).status, 426)
})

test('places and messages are read strictly', () => {
  assert.deepEqual(place('-420,0'), [-420, 0])
  for (const odd of ['', '1', '1.5,2', '1e3,2', ' 1,2', '1,2\n3', 5, null, new Uint8Array(4)]) assert.equal(place(odd), null, String(odd))
  assert.deepEqual(read('{"at":[[1,2,3],[1,"x",3],[1,2],null],"count":-1,"you":7}'), { you: 7, count: undefined, gone: undefined, at: [[1, 2, 3]] })
  for (const odd of ['nope', 'null', '[]', '5']) assert.deepEqual(read(odd).at ?? [], [])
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
  const end = new Uint8Array(await (await fetch(film, { headers: { range: `bytes=${whole.length - 10}-` } })).arrayBuffer())
  assert.deepEqual(end, whole.slice(-10))
  assert.equal((await fetch(film, { headers: { range: `bytes=${whole.length}-` } })).status, 416)
})

test('ranges are read strictly', () => {
  assert.deepEqual(piece('bytes=5-9', 100), { from: 5, to: 9 })
  assert.deepEqual(piece('bytes=5-999', 100), { from: 5, to: 99 })
  assert.deepEqual(piece('bytes=-10', 100), { from: 90, to: 99 })
  assert.deepEqual(piece('bytes=-500', 100), { from: 0, to: 99 })
  for (const odd of ['bytes=-', 'bytes=9-5', 'bytes=0-1,4-5', 'items=0-1', 'bytes=a-b', '']) assert.equal(piece(odd, 100), null, odd)
  for (const out of ['bytes=100-', 'bytes=-0']) assert.equal(piece(out, 100), 'outside', out)
})

import { DurableObject } from 'cloudflare:workers'
import { bundle, length, shorten } from '../src/here/wire'
import { piece } from './piece'
import { calm, MOST, networks, type Pace, PER_AREA, PER_LINE } from './room'

// what the page is served for, everything else in the request is a file (wrangler.jsonc)
type Env = { FILES: Fetcher; ROOM: DurableObjectNamespace<Room>; JOINS: RateLimit; ORIGIN?: string }

// Cloudflare sets this one itself, whatever a visitor claims
const networksOf = (request: Request) => networks(request.headers.get('cf-connecting-ip') ?? 'unknown')
const no = (status: number, why: string) => new Response(why, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })

export default {
  async fetch(request, env) {
    const { pathname, host } = new URL(request.url)
    if (pathname.endsWith('.mp4')) return film(request, env.FILES)
    if (pathname !== '/here') return no(404, 'Nothing here')
    if (request.headers.get('upgrade') !== 'websocket') return no(426, 'Expected a socket')
    // only its own page gets in, and while developing the one ORIGIN names
    const origin = request.headers.get('origin') ?? ''
    if (origin !== env.ORIGIN && !(URL.canParse(origin) && new URL(origin).host === host)) return no(403, 'Not from this site')
    // asked before the room is, which has only one pair of hands
    const { success } = await env.JOINS.limit({ key: networksOf(request)[0] })
    if (!success) return no(429, 'Too many visits, try again in a minute')
    return env.ROOM.getByName('page').fetch(request)
  },
} satisfies ExportedHandler<Env>

/** Cloudflare sends files whole, and Safari doesn't play a film it can't get in pieces. */
async function film(request: Request, files: Fetcher) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return no(405, 'Films can only be watched')
  const whole = await files.fetch(new Request(request.url, { method: request.method }))
  const headers = new Headers(whole.headers)
  if (!whole.ok) return whole
  headers.set('accept-ranges', 'bytes')
  const range = request.headers.get('range')
  if (!range || request.method !== 'GET') return new Response(whole.body, { status: 200, headers })
  // the largest film is a good megabyte
  const bytes = await whole.arrayBuffer()
  const part = piece(range, bytes.byteLength)
  if (part === null) return new Response(bytes, { status: 200, headers })
  if (part === 'outside') return new Response(null, { status: 416, headers: { 'content-range': `bytes */${bytes.byteLength}` } })
  headers.set('content-range', `bytes ${part.from}-${part.to}/${bytes.byteLength}`)
  headers.delete('content-length')
  return new Response(bytes.slice(part.from, part.to + 1), { status: 206, headers })
}

/** What a socket carries with it while the room sleeps. */
type Seat = { id: number; last: Uint8Array | null }

// everybody who speaks within this goes out in one message
const BEAT_MS = 200
// how many messages of one page may wait for a beat
const WAITING = 2
// how long after the last word everybody's place is written onto their socket, so the room can sleep
const SETTLE_MS = 1500

/** Who is on the page right now, and where they are. It writes nothing to disk, and sleeps while nobody moves. */
export class Room extends DurableObject<Env> {
  // what goes out with the next beats, for each page in the order it came
  #notes = new Map<number, Uint8Array[]>()
  #last = new Map<WebSocket, Seat>()
  #pace = new Map<number, Pace>()
  // somebody came or left since the last beat, and who of them the others have seen
  #changed = false
  #gone: number[] = []
  #beat: ReturnType<typeof setTimeout> | undefined
  #settle: ReturnType<typeof setTimeout> | undefined

  override async fetch(request: Request): Promise<Response> {
    // the socket's tags, and gone with it
    const [line, area] = networksOf(request)
    const inside = (tag?: string) => this.ctx.getWebSockets(tag).length
    if (inside() >= MOST || inside(line) >= PER_LINE || inside(area) >= PER_AREA) return no(503, 'Full')
    const { 0: theirs, 1: ours } = new WebSocketPair()
    const id = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
    // where everybody is already
    const places = new Map(
      this.#open().flatMap((socket) => {
        const { id: other, last } = this.#seat(socket)
        return last ? [[other, last] as const] : []
      }),
    )
    this.ctx.acceptWebSocket(ours, [line, area])
    ours.serializeAttachment({ id, last: null } satisfies Seat)
    ours.send(JSON.stringify({ you: id, count: this.#open().length }))
    if (places.size) ours.send(bundle(places))
    this.#changed = true
    this.#wait()
    return new Response(null, { status: 101, webSocket: theirs })
  }

  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    if (socket.readyState !== WebSocket.OPEN) return
    const seat = this.#seat(socket)
    const note = typeof message === 'string' ? null : new Uint8Array(message)
    const pace = calm(this.#pace.get(seat.id), Date.now())
    if (!note?.length || length(note) !== note.length || !pace) {
      // webSocketClose does the rest
      socket.close(1008, 'Too much')
      return
    }
    this.#pace.set(seat.id, pace)
    // A slow network hands over two at once, and the second waits for the next beat. With more than that the newest one counts.
    const queue = this.#notes.get(seat.id) ?? []
    this.#notes.set(seat.id, [...queue.slice(0, WAITING - 1), note])
    this.#last.set(socket, { id: seat.id, last: shorten(note) })
    this.#wait()
    clearTimeout(this.#settle ?? null)
    this.#settle = setTimeout(() => {
      for (const [one, place] of this.#last) one.serializeAttachment(place)
      this.#last.clear()
    }, SETTLE_MS)
  }

  override webSocketClose(socket: WebSocket) {
    socket.close()
    this.#leave(socket)
  }

  override webSocketError(socket: WebSocket) {
    this.#leave(socket)
  }

  #open = () => this.ctx.getWebSockets().filter((one) => one.readyState === WebSocket.OPEN)
  #seat = (socket: WebSocket): Seat => this.#last.get(socket) ?? socket.deserializeAttachment()

  /** Only the beat ever sends to everybody, however fast somebody speaks, comes or leaves: it can't be theirs to trigger. */
  #wait() {
    this.#beat ??= setTimeout(() => this.#send(), BEAT_MS)
  }

  #send() {
    this.#beat = undefined
    const now = new Map<number, Uint8Array>()
    for (const [id, [first, ...later]] of this.#notes) {
      if (first) now.set(id, first)
      if (later.length) this.#notes.set(id, later)
      else this.#notes.delete(id)
    }
    if (now.size) this.#tell(bundle(now))
    if (this.#changed) this.#tell(JSON.stringify({ gone: this.#gone, count: this.#open().length }))
    this.#changed = false
    this.#gone = []
    if (this.#notes.size) this.#wait()
  }

  #tell(message: string | Uint8Array<ArrayBuffer>) {
    for (const socket of this.#open()) socket.send(message)
  }

  #leave(socket: WebSocket) {
    const { id, last } = this.#seat(socket)
    this.#notes.delete(id)
    this.#last.delete(socket)
    this.#pace.delete(id)
    if (last) this.#gone.push(id)
    this.#changed = true
    this.#wait()
  }
}

import { DurableObject } from 'cloudflare:workers'
import { bundle, length, shorten } from '../src/here/wire'
import { piece } from './piece'
import { MOST, PER_ADDRESS, PER_SECOND } from './room'

// what the page is served for, everything else in the request is a file (wrangler.jsonc)
type Env = { FILES: Fetcher; ROOM: DurableObjectNamespace<Room>; ORIGIN?: string }

export default {
  async fetch(request, env) {
    const { pathname, host } = new URL(request.url)
    if (pathname.endsWith('.mp4')) return film(request, env.FILES)
    if (pathname !== '/here') return new Response('Nothing here', { status: 404 })
    if (request.headers.get('upgrade') !== 'websocket') return new Response('Expected a socket', { status: 426 })
    // only its own page gets in, and while developing the one ORIGIN names
    const origin = request.headers.get('origin') ?? ''
    if (origin !== env.ORIGIN && !(URL.canParse(origin) && new URL(origin).host === host)) return new Response('Not from this site', { status: 403 })
    return env.ROOM.getByName('page').fetch(request)
  },
} satisfies ExportedHandler<Env>

/** Cloudflare sends files whole, and Safari doesn't play a film it can't get in pieces. */
async function film(request: Request, files: Fetcher) {
  const whole = await files.fetch(new Request(request.url, { method: request.method === 'HEAD' ? 'HEAD' : 'GET' }))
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
  #sent = new Map<number, { since: number; count: number }>()
  #beat: ReturnType<typeof setTimeout> | undefined
  #settle: ReturnType<typeof setTimeout> | undefined

  override async fetch(request: Request): Promise<Response> {
    // Cloudflare sets this one itself. It is the socket's tag, and gone with it.
    const address = request.headers.get('cf-connecting-ip') ?? 'unknown'
    if (this.ctx.getWebSockets().length >= MOST || this.ctx.getWebSockets(address).length >= PER_ADDRESS) return new Response('Full', { status: 503 })
    const { 0: theirs, 1: ours } = new WebSocketPair()
    const id = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
    // where everybody is already
    const places = new Map(
      this.#open().flatMap((socket) => {
        const { id: other, last } = this.#seat(socket)
        return last ? [[other, last] as const] : []
      }),
    )
    this.ctx.acceptWebSocket(ours, [address])
    ours.serializeAttachment({ id, last: null } satisfies Seat)
    ours.send(JSON.stringify({ you: id }))
    if (places.size) ours.send(bundle(places))
    this.#tell(JSON.stringify({ count: this.#open().length }))
    return new Response(null, { status: 101, webSocket: theirs })
  }

  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    if (socket.readyState !== WebSocket.OPEN) return
    const seat = this.#seat(socket)
    const note = typeof message === 'string' ? null : new Uint8Array(message)
    if (!note?.length || length(note) !== note.length || !this.#calm(seat.id)) {
      // webSocketClose does the rest
      socket.close(1008, 'Too much')
      return
    }
    // Only the beat ever sends, however fast somebody speaks: every message goes out to everybody, so it can't be theirs to trigger.
    // A slow network hands over two at once, and the second waits for the next beat. With more than that the newest one counts.
    const queue = this.#notes.get(seat.id) ?? []
    this.#notes.set(seat.id, [...queue.slice(0, WAITING - 1), note])
    this.#last.set(socket, { id: seat.id, last: shorten(note) })
    this.#beat ??= setTimeout(() => this.#send(), BEAT_MS)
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

  #open = (without?: WebSocket) => this.ctx.getWebSockets().filter((one) => one !== without && one.readyState === WebSocket.OPEN)
  #seat = (socket: WebSocket): Seat => this.#last.get(socket) ?? socket.deserializeAttachment()

  #send() {
    this.#beat = undefined
    const now = new Map<number, Uint8Array>()
    for (const [id, [first, ...later]] of this.#notes) {
      if (first) now.set(id, first)
      if (later.length) this.#notes.set(id, later)
      else this.#notes.delete(id)
    }
    if (now.size) this.#tell(bundle(now))
    if (this.#notes.size) this.#beat = setTimeout(() => this.#send(), BEAT_MS)
  }

  #tell(message: string | Uint8Array<ArrayBuffer>, without?: WebSocket) {
    for (const socket of this.#open(without)) socket.send(message)
  }

  #leave(socket: WebSocket) {
    const { id } = this.#seat(socket)
    this.#notes.delete(id)
    this.#last.delete(socket)
    this.#sent.delete(id)
    this.#tell(JSON.stringify({ gone: id, count: this.#open(socket).length }), socket)
  }

  #calm(id: number) {
    const now = Date.now()
    const last = this.#sent.get(id)
    if (!last || now - last.since >= 1000) this.#sent.set(id, { since: now, count: 1 })
    else if (++last.count > PER_SECOND) return false
    return true
  }
}

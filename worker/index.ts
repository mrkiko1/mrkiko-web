import { DurableObject } from 'cloudflare:workers'
import { piece } from './piece'
import { MOST, PER_ADDRESS, PER_SECOND, place } from './room'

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

/** Who is on the page right now, and where their pointers are. It writes nothing down, and sleeps while nobody moves. */
export class Room extends DurableObject<Env> {
  #moved = new Map<number, [number, number]>()
  #sent = new Map<number, { since: number; count: number }>()
  #timer: ReturnType<typeof setTimeout> | undefined

  override async fetch(request: Request): Promise<Response> {
    // Cloudflare sets this one itself. It is the socket's tag, and gone with it.
    const address = request.headers.get('cf-connecting-ip') ?? 'unknown'
    if (this.ctx.getWebSockets().length >= MOST || this.ctx.getWebSockets(address).length >= PER_ADDRESS) return new Response('Full', { status: 503 })
    const { 0: theirs, 1: ours } = new WebSocketPair()
    const id = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
    this.ctx.acceptWebSocket(ours, [address])
    ours.serializeAttachment(id)
    ours.send(JSON.stringify({ you: id }))
    this.#tell({ count: this.#open().length })
    return new Response(null, { status: 101, webSocket: theirs })
  }

  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    if (socket.readyState !== WebSocket.OPEN) return
    const id: number = socket.deserializeAttachment()
    const at = place(message)
    if (!at || !this.#calm(id)) {
      // webSocketClose does the rest
      socket.close(1008, 'Too much')
      return
    }
    this.#moved.set(id, at)
    // everybody who moves within a moment goes into one message
    this.#timer ??= setTimeout(() => {
      this.#timer = undefined
      this.#tell({ at: [...this.#moved].map(([one, [x, y]]) => [one, x, y]) })
      this.#moved.clear()
    }, 50)
  }

  override webSocketClose(socket: WebSocket) {
    socket.close()
    this.#leave(socket)
  }

  override webSocketError(socket: WebSocket) {
    this.#leave(socket)
  }

  #open = (without?: WebSocket) => this.ctx.getWebSockets().filter((one) => one !== without && one.readyState === WebSocket.OPEN)

  #tell(message: object, without?: WebSocket) {
    const text = JSON.stringify(message)
    for (const socket of this.#open(without)) socket.send(text)
  }

  #leave(socket: WebSocket) {
    const id: number = socket.deserializeAttachment()
    this.#moved.delete(id)
    this.#sent.delete(id)
    this.#tell({ gone: id, count: this.#open(socket).length }, socket)
  }

  #calm(id: number) {
    const now = Date.now()
    const last = this.#sent.get(id)
    if (!last || now - last.since >= 1000) this.#sent.set(id, { since: now, count: 1 })
    else if (++last.count > PER_SECOND) return false
    return true
  }
}

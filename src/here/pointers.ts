import { follower } from '../spring'

// how often this page tells the others where its pointer is
const SEND_MS = 50
// how stiffly the others' pointers follow, per second: soft enough to hide those steps
const PULL = 18
// a pointer that has stopped goes away after a while
const REST_MS = 6000
// more would be a swarm
const SHOWN = 12
const COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#38d9a9', '#4dabf7', '#9775fa', '#f783ac']

const SHAPE =
  '<svg viewBox="0 0 16 16" width="20" height="20"><path d="M1.5 1.5 6.2 14l2.2-5.6L14 6.2Z" stroke="#161618" stroke-width="1.5" stroke-linejoin="round"/></svg>'

const colourOf = (id: number) => COLORS[id % COLORS.length] ?? ''

type Pointer = { element: HTMLElement; x: ReturnType<typeof follower>; y: ReturnType<typeof follower>; to: [number, number]; rest: number }

/** Reads what the server sent. Anything odd is ignored. */
export function read(text: unknown) {
  let raw: unknown
  try {
    raw = JSON.parse(String(text))
  } catch {
    return {}
  }
  const message = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const number = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined)
  const at = (Array.isArray(message.at) ? message.at : []).filter(
    (one): one is [number, number, number] => Array.isArray(one) && one.length === 3 && one.every((value) => Number.isFinite(value)),
  )
  return { you: number(message.you), count: number(message.count), gone: number(message.gone), at }
}

/** Connects while the page is looked at. Places are measured from the middle of the column, so they mean the same on every screen. */
export function startPointers(layer: HTMLElement, onHere: (count: number, colour: string | undefined) => void) {
  const showing = matchMedia('(hover: hover) and (width >= 60rem) and (prefers-reduced-motion: no-preference)').matches
  const pointers = new Map<number, Pointer>()
  let socket: WebSocket | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let wait = 2000
  let mine = -1
  let alone = true
  let frame = 0
  let last = 0
  let next: string | undefined
  let mouse: { x: number; y: number } | undefined

  const drop = (id: number) => {
    const pointer = pointers.get(id)
    if (!pointer) return
    pointers.delete(id)
    pointer.element.dataset.gone = ''
    setTimeout(() => pointer.element.remove(), 300)
  }
  const step = (now: number) => {
    const seconds = Math.min(now - last, 50) / 1000
    last = now
    const [half, height] = [innerWidth / 2 - 22, layer.clientHeight - 22]
    let moving = false
    for (const [id, { element, x, y, to, rest }] of pointers) {
      if (now > rest) {
        drop(id)
        continue
      }
      moving = true
      x.step(Math.min(half, Math.max(-half, to[0])), seconds)
      y.step(Math.min(height, to[1]), seconds)
      element.style.transform = `translate(${x.at.toFixed(1)}px, ${y.at.toFixed(1)}px)`
    }
    frame = moving ? requestAnimationFrame(step) : 0
  }
  const move = (id: number, x: number, y: number) => {
    if (id === mine) return
    let pointer = pointers.get(id)
    if (!pointer) {
      if (pointers.size >= SHOWN) return
      const element = document.createElement('div')
      element.innerHTML = SHAPE
      element.style.color = colourOf(id)
      layer.append(element)
      pointer = { element, x: follower(PULL), y: follower(PULL), to: [x, y], rest: 0 }
      pointer.x.jump(x)
      pointer.y.jump(y)
      pointers.set(id, pointer)
    }
    pointer.to = [x, y]
    pointer.rest = performance.now() + REST_MS
    if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(step)
    }
  }

  const connect = () => {
    if (socket || document.hidden) return
    const current = new WebSocket(`${location.origin.replace('http', 'ws')}/here`)
    socket = current
    current.onmessage = (event) => {
      const { you, count, gone, at = [] } = read(event.data)
      wait = 2000
      if (you !== undefined) mine = you
      // the others see this page's pointer in the colour its number gives it
      if (count !== undefined) alone = count < 2
      if (count !== undefined) onHere(count, showing ? colourOf(mine) : undefined)
      if (gone !== undefined) drop(gone)
      if (showing) for (const [id, x, y] of at) move(id, x, y)
    }
    current.onclose = () => {
      if (socket !== current) return
      leave()
      // the page works without it, so it asks less and less often
      retry = setTimeout(connect, wait)
      wait = Math.min(wait * 2, 120_000)
    }
  }
  const leave = () => {
    clearTimeout(retry)
    const old = socket
    socket = undefined
    old?.close()
    onHere(0, undefined)
    for (const id of [...pointers.keys()]) drop(id)
  }

  const note = () => {
    if (mouse) next = `${Math.round(mouse.x - document.documentElement.clientWidth / 2)},${Math.max(0, Math.round(mouse.y + scrollY))}`
  }
  let sent = ''
  const sending = setInterval(() => {
    // nobody to show it to
    if (alone || !next || next === sent || socket?.readyState !== WebSocket.OPEN) return
    sent = next
    socket.send(next)
  }, SEND_MS)
  const listening = new AbortController()
  const { signal } = listening
  if (showing) {
    window.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse') return
        mouse = { x: event.clientX, y: event.clientY }
        note()
      },
      { passive: true, signal },
    )
    window.addEventListener('scroll', note, { passive: true, signal })
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : connect()), { signal })
  connect()

  return () => {
    listening.abort()
    clearInterval(sending)
    leave()
    cancelAnimationFrame(frame)
  }
}

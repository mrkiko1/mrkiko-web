import { createGlide, createPath, createTrail, SLACK } from './path'
import { measure, placeOf, pointOf } from './places'
import { EVERY, type Note, POINTS, unbundle, write } from './wire'

// a screen with more of them would show nothing else
const SHOWN = 60
const COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#38d9a9', '#4dabf7', '#9775fa', '#f783ac']

const SHAPE =
  '<svg viewBox="0 0 16 16" width="20" height="20"><path d="M1.5 1.5 6.2 14l2.2-5.6L14 6.2Z" stroke="#161618" stroke-width="1.5" stroke-linejoin="round"/></svg>'

const colourOf = (id: number) => COLORS[id % COLORS.length] ?? ''

/** Something that is played back and glided after: a pointer, or a mark on the scrollbar. */
type Track = { path: ReturnType<typeof createPath>; glide: ReturnType<typeof createGlide> }

type Other = {
  note: Note
  mark: Track & { element: HTMLElement }
  pointer: (Track & { element: HTMLElement }) | null
  /** When its pointer comes up or goes away, because the playback runs behind. */
  turn: { at: number; away: boolean } | null
  /** Until when there is something to play. */
  until: number
}

/** Reads the words the Worker sends next to the bytes. Anything odd is ignored. */
export function read(text: unknown) {
  let raw: unknown
  try {
    raw = JSON.parse(String(text))
  } catch {
    raw = null
  }
  const message = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const number = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined)
  const gone = (Array.isArray(message.gone) ? message.gone : []).map(number).filter((id) => id !== undefined)
  return { you: number(message.you), count: number(message.count), gone }
}

/** Connects while the page is looked at. `layer` holds the pointers and lies on the page, `rail` holds the marks next to the scrollbar. */
export function startPointers(layer: HTMLElement, rail: HTMLElement, onHere: (count: number, colour: string | undefined) => void) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const mouse = matchMedia('(hover: hover)').matches
  const showing = !calm && mouse
  const others = new Map<number, Other>()
  let boxes = measure()
  let measured = 0
  let origin = { left: 0, top: 0 }
  let page = 1
  let socket: WebSocket | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let wait = 2000
  let mine = -1
  let count = 1
  let frame = 0
  let last = 0

  // ---- the others

  const drop = (id: number) => {
    const other = others.get(id)
    if (!other) return
    others.delete(id)
    for (const element of [other.mark.element, other.pointer?.element]) {
      if (!element) continue
      element.dataset.gone = ''
      setTimeout(() => element.remove(), 300)
    }
  }
  const track = (unit?: number): Track => ({ path: createPath(), glide: createGlide(unit) })
  const drawPointer = ({ element }: { element: HTMLElement }, x: number, y: number) => {
    const [right, bottom] = [document.documentElement.clientWidth - 22, page - 22]
    const [left, top] = [Math.min(right, Math.max(2, x)) - origin.left, Math.min(bottom, Math.max(2, y)) - origin.top]
    element.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`
  }
  // marks count from 0 at the top of the page to 1
  const drawMark = ({ element }: { element: HTMLElement }, height: number) => {
    element.style.transform = `translateY(${(height * innerHeight).toFixed(1)}px)`
  }
  /** The parts as they are now: the cover grows into a video, and words change with the song. Once a second is enough. */
  const look = () => {
    const now = performance.now()
    if (now - measured < EVERY / 2) return
    measured = now
    boxes = measure()
  }
  const heightOf = ({ spot }: Note) => Math.min(1, Math.max(0, pointOf(boxes, spot).y / page))

  const step = (now: number) => {
    const seconds = Math.min(now - last, 50) / 1000
    last = now
    let moving = false
    for (const other of others.values()) {
      const { mark, pointer, turn } = other
      if (now > other.until) continue
      const height = mark.glide.step(mark.path.at(now, EVERY), seconds)
      drawMark(mark, height.y)
      let there = height.there
      if (pointer) {
        const place = pointer.glide.step(pointer.path.at(now, EVERY), seconds)
        drawPointer(pointer, place.x, place.y)
        there &&= place.there
      }
      if (pointer && turn && now >= turn.at) {
        pointer.element.toggleAttribute('data-gone', turn.away)
        other.turn = null
      }
      // it may only stop once the last word has been played and the glide is over
      if (there && now > other.until - 1000) other.until = 0
      else moving = true
    }
    frame = moving ? requestAnimationFrame(step) : 0
  }
  const wake = () => {
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(step)
  }
  const appear = (other: Other, id: number, now: number) => {
    if (!other.pointer) {
      if (!showing || layer.childElementCount >= SHOWN) return
      const element = document.createElement('div')
      element.innerHTML = SHAPE
      element.style.color = colourOf(id)
      element.dataset.gone = ''
      layer.append(element)
      other.pointer = { element, ...track() }
    }
    const [first] = other.note.path
    if (!first) return
    // it comes up where it is, instead of rushing there from where it was before
    Object.assign(other.pointer, track())
    const place = pointOf(boxes, first)
    other.pointer.glide.jump(place)
    drawPointer(other.pointer, place.x, place.y)
    other.turn = { at: now + SLACK, away: false }
  }
  const hear = (id: number, note: Note) => {
    if (id === mine) return
    look()
    const now = performance.now()
    let other = others.get(id)
    const height = heightOf(note)
    if (!other) {
      const element = document.createElement('i')
      element.style.color = colourOf(id)
      // three lanes, so people who are close together still show as several
      element.style.setProperty('--lane', `${id % 3}`)
      rail.append(element)
      other = { note, mark: { element, ...track(innerHeight) }, pointer: null, turn: null, until: 0 }
      others.set(id, other)
      other.mark.path.put(0, height)
      other.mark.glide.jump({ x: 0, y: height })
      drawMark(other.mark, height)
    }
    if (calm) {
      other.mark.path.put(0, height)
      drawMark(other.mark, height)
      other.note = note
      return
    }
    const hidden = !other.pointer || other.note.away || other.turn?.away
    // the path it came by still counts where only the page was scrolled
    other.note = note.path.length || !other.note.path.length ? note : { ...note, path: other.note.path }
    other.mark.path.add([{ x: 0, y: height }], now, EVERY)
    if (note.path.length) {
      if (hidden) appear(other, id, now)
      const places = note.path.map((place) => pointOf(boxes, place))
      other.pointer?.path.add(places, now, EVERY / places.length)
      // starts the wait for its next rest over
      for (const animation of other.pointer?.element.getAnimations() ?? []) if (animation instanceof CSSAnimation) animation.currentTime = 0
    }
    if (note.away && other.pointer) other.turn = { at: now + EVERY + SLACK, away: true }
    other.until = now + EVERY + SLACK + 1500
    wake()
  }

  // ---- this page

  const trail = createTrail()
  let at: { x: number; y: number } | undefined
  let away = false
  let sending: ReturnType<typeof setTimeout> | undefined
  let sent = ''

  const send = () => {
    sending = undefined
    if (socket?.readyState !== WebSocket.OPEN) return
    look()
    const spot = placeOf(boxes, document.documentElement.clientWidth / 2, scrollY + innerHeight / 2)
    const path = trail.take(performance.now(), EVERY, POINTS).map(({ x, y }) => placeOf(boxes, x, y))
    const note = write({ spot, path, away })
    // the same thing twice tells nobody anything
    const key = note.join()
    if (key === sent) return
    sent = key
    socket.send(note)
  }
  /** Sends once enough has been gathered. Without movement there is no timer at all. */
  const gather = () => {
    // alone, nobody needs to know
    if (count < 2) return
    sending ??= setTimeout(send, EVERY)
  }
  const note = () => {
    if (at) trail.add(performance.now(), at.x, at.y + scrollY)
    gather()
  }

  const connect = () => {
    if (socket || document.hidden) return
    const current = new WebSocket(`${location.origin.replace('http', 'ws')}/here`)
    current.binaryType = 'arraybuffer'
    socket = current
    current.onmessage = ({ data }) => {
      wait = 2000
      if (data instanceof ArrayBuffer) {
        for (const [id, heard] of unbundle(data)) hear(id, heard)
        return
      }
      const said = read(data)
      if (said.you !== undefined) mine = said.you
      for (const id of said.gone) drop(id)
      if (said.count === undefined) return
      const more = said.count > count
      count = said.count
      // the others see this page's pointer in the colour its number gives it
      onHere(count, mouse ? colourOf(mine) : undefined)
      // whoever has just come wants to know where everybody is
      if (more) {
        sent = ''
        gather()
      }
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
    clearTimeout(sending)
    sending = undefined
    sent = ''
    count = 1
    const old = socket
    socket = undefined
    old?.close()
    onHere(0, undefined)
    for (const id of [...others.keys()]) drop(id)
  }

  const reshape = () => {
    measured = 0
    look()
    page = Math.max(1, document.documentElement.scrollHeight)
    const { left, top } = layer.getBoundingClientRect()
    origin = { left: left + scrollX, top: top + scrollY }
    for (const { note, mark, pointer } of others.values()) {
      const height = heightOf(note)
      mark.path.put(0, height)
      mark.glide.jump({ x: 0, y: height })
      drawMark(mark, height)
      const place = note.path.at(-1)
      if (!place || !pointer) continue
      const at = pointOf(boxes, place)
      pointer.path.put(at.x, at.y)
      pointer.glide.jump(at)
      drawPointer(pointer, at.x, at.y)
    }
  }
  const resized = new ResizeObserver(reshape)
  resized.observe(document.body)

  const listening = new AbortController()
  const { signal } = listening
  if (mouse) {
    window.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse') return
        at = { x: event.clientX, y: event.clientY }
        away = false
        note()
      },
      { passive: true, signal },
    )
    document.documentElement.addEventListener(
      'pointerleave',
      () => {
        away = true
        gather()
      },
      { signal },
    )
  }
  window.addEventListener('scroll', note, { passive: true, signal })
  window.addEventListener('resize', reshape, { passive: true, signal })
  document.addEventListener('visibilitychange', () => (document.hidden ? leave() : connect()), { signal })
  reshape()
  connect()

  return () => {
    listening.abort()
    resized.disconnect()
    leave()
    cancelAnimationFrame(frame)
  }
}

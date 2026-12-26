// What pages and the Worker say to each other about pointers. Bytes instead of words: a whole second of somebody's path
// fits into 104 of them.

/** A place on a part of the page: which part, and how far across and down it (places.ts). The same on every screen. */
export type Place = { part: number; x: number; y: number }

/** Where somebody is looking, and the path of their pointer since the last time. `away` when it has left the window. */
export type Note = { spot: Place; path: Place[]; away: boolean }

/** How long a page gathers before it sends, in ms. */
export const EVERY = 1000
/** Into how many points that is cut, the most one note can carry: one every 50 ms draws a curve nobody can tell from the real one. */
export const POINTS = 20
/** How many parts of the page can be told apart, which is what one byte holds. */
export const PARTS = 255
const HEAD = 4
const POINT = 5
const COUNT = 0x1f
const AWAY = 0x20
// the finest step a number can take: 4 to either side in 16 bits
const FINE = 8192

const pack = (value: number) => Math.max(-32768, Math.min(32767, Math.round(value * FINE)))

export function write({ spot, path, away }: Note): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEAD + path.length * POINT)
  const view = new DataView(bytes.buffer)
  view.setUint8(0, path.length | (away ? AWAY : 0))
  view.setUint8(1, spot.part)
  view.setInt16(2, pack(spot.y))
  path.forEach(({ part, x, y }, i) => {
    view.setUint8(HEAD + i * POINT, part)
    view.setInt16(HEAD + i * POINT + 1, pack(x))
    view.setInt16(HEAD + i * POINT + 3, pack(y))
  })
  return bytes
}

/** How long the note at this place is, or 0 when it isn't one. */
export function length(bytes: Uint8Array, at = 0) {
  const first = bytes[at] ?? 0xff
  const count = first & COUNT
  const size = HEAD + count * POINT
  if (count > POINTS || first & ~(COUNT | AWAY) || at + size > bytes.length || (bytes[at + 1] ?? PARTS) >= PARTS) return 0
  for (let i = 0; i < count; i++) if ((bytes[at + HEAD + i * POINT] ?? PARTS) >= PARTS) return 0
  return size
}

function readNote(view: DataView, at: number): Note {
  const first = view.getUint8(at)
  const path = Array.from({ length: first & COUNT }, (_, i) => {
    const point = at + HEAD + i * POINT
    return { part: view.getUint8(point), x: view.getInt16(point + 1) / FINE, y: view.getInt16(point + 3) / FINE }
  })
  return { spot: { part: view.getUint8(at + 1), x: 0.5, y: view.getInt16(at + 2) / FINE }, path, away: Boolean(first & AWAY) }
}

/** The same note with only the last point of its path, for somebody who comes later. */
export function shorten(note: Uint8Array) {
  const count = (note[0] ?? 0) & COUNT
  if (count < 2) return note
  const short = new Uint8Array(HEAD + POINT)
  short.set(note.subarray(0, HEAD))
  short[0] = 1 | ((note[0] ?? 0) & AWAY)
  short.set(note.subarray(note.length - POINT), HEAD)
  return short
}

/** Everybody's notes in one message, each behind the number of whoever wrote it. */
export function bundle(notes: Map<number, Uint8Array>): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array([...notes.values()].reduce((sum, note) => sum + 4 + note.length, 0))
  const view = new DataView(bytes.buffer)
  let at = 0
  for (const [id, note] of notes) {
    view.setUint32(at, id)
    bytes.set(note, at + 4)
    at += 4 + note.length
  }
  return bytes
}

/** Stops at the first thing that makes no sense. */
export function unbundle(message: ArrayBuffer): [id: number, note: Note][] {
  const [bytes, view] = [new Uint8Array(message), new DataView(message)]
  const out: [number, Note][] = []
  for (let at = 0; at + 4 < bytes.length; ) {
    const size = length(bytes, at + 4)
    if (!size) break
    out.push([view.getUint32(at), readNote(view, at + 4)])
    at += 4 + size
  }
  return out
}

import { piecesOf, type Song, songAt, trackOf } from './songs'

/** How far past the playing moment the song is fetched, in seconds, and how little may be left before more is. */
const [AHEAD, LOW] = [10, 7]
// near its end, a song has the start of the next one fetched, so one follows the other without a breath
const NEXT = 10

declare global {
  interface Window {
    /** Safari's MediaSource, the only one an iPhone has. */
    ManagedMediaSource?: typeof MediaSource
  }
}

const has = (buffer: SourceBuffer, at: number) =>
  Array.from({ length: buffer.buffered.length }, (_, i) => i).some((i) => buffer.buffered.start(i) <= at && buffer.buffered.end(i) >= at)

/** A file of a song. They never change, so whatever was fetched once comes from the browser's cache. */
async function get(address: string, signal: AbortSignal) {
  const answer = await fetch(address, { signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) })
  if (!answer.ok) throw new Error(`${address} answered ${answer.status}`)
  return answer.arrayBuffer()
}

/**
 * Plays the song at a place in the strip while fetching no more than the next ten seconds of it. Returns what ends it.
 * A browser that can't be fed like this gets the whole file's address, and fetches as it likes.
 */
export function stream(video: HTMLVideoElement, slot: number): () => void {
  const song: Song = songAt(slot)
  const Source = window.ManagedMediaSource ?? window.MediaSource
  const [head, ...files] = piecesOf(song)
  if (!head || !files.length || !Source?.isTypeSupported(song.type)) {
    video.src = trackOf(song)
    return () => {}
  }

  const starts = (i: number) => song.parts[i] ?? song.seconds
  const source = new Source()
  const gone = new AbortController()
  let fetching = new AbortController()
  let buffer: SourceBuffer | undefined
  let busy = false
  let opened = false
  let failed = 0
  // when it may try again after a failure
  let after = 0
  let readied = false

  const append = (data: ArrayBuffer) =>
    new Promise<void>((resolve, reject) => {
      if (gone.signal.aborted || !buffer) return resolve()
      buffer.addEventListener('updateend', () => resolve(), { once: true })
      try {
        buffer.appendBuffer(data)
      } catch (error) {
        reject(error)
      }
    })

  /** Whether a piece is here already, asked just after its start, which a short last piece has too. */
  const holds = (i: number) => Boolean(buffer) && has(buffer as SourceBuffer, Math.min(starts(i) + 0.5, (starts(i) + starts(i + 1)) / 2))

  /** The next piece that is missing from here on, if it is due. */
  const wanted = () => {
    if (!buffer) return
    const now = video.currentTime
    let next = Math.max(
      0,
      song.parts.findLastIndex((at) => at <= now),
    )
    // past what is already here
    while (next < files.length && holds(next)) next++
    return next < files.length && starts(next) < now + AHEAD ? next : undefined
  }

  // once it has run low it fills right up, so the connection rests in between
  let filling = true
  const fill = async () => {
    if (busy || !buffer || gone.signal.aborted || performance.now() < after) return
    if (!readied && video.currentTime > song.seconds - NEXT) {
      readied = true
      // only to have them in the cache
      for (const address of piecesOf(songAt(slot + 1)).slice(0, 3)) get(address, gone.signal).catch(() => {})
    }
    const next = wanted()
    if (next === undefined) {
      filling = false
      return
    }
    if (!filling && starts(next) > video.currentTime + LOW) return
    filling = true

    busy = true
    fetching = new AbortController()
    const { signal } = fetching
    try {
      // the head says what is in the file, and goes in once
      if (!opened) {
        await append(await get(head, signal))
        opened = true
      }
      const data = await get(files[next] ?? '', signal)
      if (!signal.aborted) await append(data)
      // skipped away from in the meantime: the buffer is gone with its player
      if (gone.signal.aborted) return
      failed = 0
      // without this a song never says that it has ended, also after a jump back opened it again
      if (holds(files.length - 1) && source.readyState === 'open' && !buffer.updating) source.endOfStream()
    } catch {
      if (!signal.aborted && !gone.signal.aborted) {
        // a dropped connection gets longer and longer, and about half a minute, before the song counts as broken
        after = performance.now() + Math.min(8000, 500 * 2 ** failed)
        if (++failed > 7 && source.readyState === 'open') source.endOfStream('network')
      }
    } finally {
      busy = false
    }
    // straight on to the next one, without waiting for a tick, unless this one somehow didn't count
    if (!gone.signal.aborted && !failed && wanted() !== next) void fill()
  }

  const { signal } = gone
  const url = URL.createObjectURL(source)
  source.addEventListener(
    'sourceopen',
    () => {
      // it opens again when a song that had ended is sought back into
      if (buffer) return
      buffer = source.addSourceBuffer(song.type)
      source.duration = song.seconds
      void fill()
    },
    { signal },
  )
  // a jump makes what is on its way the wrong part
  video.addEventListener(
    'seeking',
    () => {
      fetching.abort()
      filling = true
      after = 0
      void fill()
    },
    { signal },
  )
  video.addEventListener('timeupdate', () => void fill(), { signal })
  // timeupdate stops while the player waits, which is when it needs more the most
  const timer = setInterval(() => void fill(), 250)

  video.disableRemotePlayback = true
  video.src = url
  return () => {
    gone.abort()
    fetching.abort()
    clearInterval(timer)
    URL.revokeObjectURL(url)
  }
}

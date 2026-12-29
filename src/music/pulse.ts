import { type RefObject, useEffect } from 'react'
import { BANDS, BEATS, type Beat } from './beat'
import { beatOf, type Song } from './songs'

/** While a song plays, says into `beat` what it sounds like at the moment it has got to. */
export function usePulse(beat: RefObject<Beat>, song: Song, video: RefObject<HTMLVideoElement | null>, playing: boolean) {
  useEffect(() => {
    const file = beatOf(song)
    if (!playing || !file) return
    const gone = new AbortController()
    fetch(file, { signal: AbortSignal.any([gone.signal, AbortSignal.timeout(10000)]) })
      .then(async (answer) => {
        if (!answer.ok) return
        const read = new Uint8Array(await answer.arrayBuffer())
        if (gone.signal.aborted) return
        beat.current = () => {
          const at = Math.floor((video.current?.currentTime ?? 0) * BEATS) * BANDS
          const band = (i: number) => (read[at + i] ?? 0) / 255
          return [band(0), band(1), band(2), band(3)]
        }
      })
      .catch(() => {}) // without it the light just flows
    return () => {
      gone.abort()
      beat.current = null
    }
  }, [beat, song, video, playing])
}

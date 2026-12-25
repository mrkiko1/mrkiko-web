import { type RefObject, useEffect, useState } from 'react'
import type { Song } from './songs'
import { loadYoutube, PLAYING, type Player } from './youtube'

// how often the copy is compared with the real player
const CHECK_MS = 250
// a jump needs a moment to land before it can be judged
const JUMP_MS = 1500

/**
 * A second copy of the video, tiny and muted, that lights the wall behind the card. No page may read the colours of a YouTube video,
 * but it may blur the video itself. Only a song whose video moves gets one, and only while it is `wanted`.
 * Says whether it is running.
 */
export function useEcho(screen: RefObject<HTMLElement | null>, leader: RefObject<Player | null>, song: Song, playing: boolean, wanted: boolean) {
  const [echo, setEcho] = useState<Player | null>(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    const holder = screen.current
    if (!holder || !wanted || !song.moves || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let gone = false
    let copy: Player | undefined
    const make = async () => {
      const { Player } = await loadYoutube()
      if (gone) return
      const spot = document.createElement('div')
      holder.replaceChildren(spot)
      new Player(spot, {
        host: 'https://www.youtube-nocookie.com',
        width: '256',
        height: '144',
        videoId: song.youtube,
        playerVars: { controls: 0, playsinline: 1, rel: 0, disablekb: 1, fs: 0, mute: 1 },
        events: {
          onReady: ({ target }) => {
            if (gone) return
            copy = target
            target.mute()
            target.loadVideoById(song.youtube, leader.current?.getCurrentTime() ?? 0)
            setEcho(target)
          },
          onStateChange: ({ data }) => {
            if (data === PLAYING && !gone) setLive(true)
          },
          onError: () => {}, // the cover's colours are still there
        },
      })
    }
    make().catch(() => {}) // the player next to it says so when YouTube can't be reached
    return () => {
      gone = true
      copy?.destroy()
      holder.replaceChildren()
      setEcho(null)
      setLive(false)
    }
  }, [screen, leader, song, wanted])

  // keeps the copy on the same frame: far off it jumps, a little off it runs faster or slower
  useEffect(() => {
    if (!echo) return
    if (!playing) {
      echo.pauseVideo()
      return
    }
    echo.playVideo()
    let jumped = 0
    const timer = setInterval(() => {
      const at = leader.current?.getCurrentTime() ?? 0
      const behind = at - echo.getCurrentTime()
      if (Math.abs(behind) <= 1) return echo.setPlaybackRate(behind > 0.08 ? 1.25 : behind < -0.08 ? 0.75 : 1)
      if (performance.now() - jumped < JUMP_MS) return
      jumped = performance.now()
      echo.seekTo(at + 0.3, true)
      echo.playVideo()
    }, CHECK_MS)
    return () => clearInterval(timer)
  }, [echo, leader, playing])

  return live && playing
}

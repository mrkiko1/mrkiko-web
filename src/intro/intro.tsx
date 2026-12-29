import { useEffect, useRef, useState } from 'react'
import { Spinner } from '../music/icons'
import './intro.css'
import { introOver, load } from './ready'

// long enough to be seen as a loading screen and not as a flicker
const SHORTEST_MS = 500
// somebody else's slow server doesn't get to hold the page up for longer
const PATIENCE_MS = 2600
// how long it takes to fade, as in intro.css
const FADE_MS = 320

/** Covers the page while it loads: the picture and a spinner. */
export function Intro({ avatar }: { avatar: string | null }) {
  const overlay = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)

  useEffect(() => {
    const page = document.documentElement
    const cover = overlay.current
    if (!cover || page.dataset.intro === undefined) {
      introOver()
      return setOver(true)
    }

    const listening = new AbortController()
    const { signal } = listening
    let gone: ReturnType<typeof setTimeout> | undefined
    const leave = () => {
      listening.abort()
      // held on screen while it fades, and what was waiting under it pops in
      cover.setAttribute('data-leaving', '')
      delete page.dataset.intro
      // index.html switched this off to start at the top. Coming back from a link should still land where they were.
      history.scrollRestoration = 'auto'
      introOver()
      gone = setTimeout(() => setOver(true), FADE_MS)
    }

    const shortest = new Promise((resolve) => setTimeout(resolve, SHORTEST_MS))
    const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS))
    Promise.all([shortest, Promise.race([load(), patience])]).then(() => !signal.aborted && leave())
    // any sign of impatience ends it. Shortcuts like command R aren't one.
    const skip = (event: Event) => {
      if (event instanceof KeyboardEvent && (event.metaKey || event.ctrlKey || event.altKey || event.key === 'Shift')) return
      leave()
    }
    for (const sign of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(sign, skip, { passive: true, signal })
    return () => {
      listening.abort()
      clearTimeout(gone)
    }
  }, [])

  if (over) return null
  return (
    <div ref={overlay} aria-hidden className="intro">
      <div className="intro-picture">{avatar && <img src={avatar} alt="" />}</div>
      <div className="size-8 text-muted-foreground">
        <Spinner on />
      </div>
    </div>
  )
}

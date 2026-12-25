import { useEffect, useRef, useState } from 'react'
import { Logo, type LogoName } from '../logos'
import './intro.css'
import { LANDING_MS, land } from './landing'
import { introOver, load } from './ready'
import { place } from './wheel'

// the wheel needs this long to put itself together
const ASSEMBLY_MS = 700
// one logo at a time, however fast everything loads
const STEP_MS = 46
// somebody else's slow server doesn't get to hold the page up for longer
const PATIENCE_MS = 2600

/** Covers the page while it loads. The ring and the wheel's one turn show how far it is, then the wheel unrolls into the page's own row of logos. */
export function Intro({ names, avatar }: { names: LogoName[]; avatar: string | null }) {
  const overlay = useRef<HTMLDivElement>(null)
  const [lit, setLit] = useState(0)
  const [rows, setRows] = useState<1 | 2>(1)
  const [over, setOver] = useState(false)

  useEffect(() => {
    const page = document.documentElement
    const cover = overlay.current
    if (!cover || page.dataset.intro === undefined) {
      introOver()
      return setOver(true)
    }

    setRows(matchMedia('(width < 40rem)').matches ? 2 : 1)
    const listening = new AbortController()
    let share = 0
    let count = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const patience = setTimeout(() => {
      share = 1
    }, PATIENCE_MS)

    const stop = () => {
      clearTimeout(timer)
      clearTimeout(patience)
      listening.abort()
    }
    const leave = () => {
      stop()
      delete page.dataset.intro
      // index.html switched this off to start at the top. Coming back from a link should still land where they were.
      history.scrollRestoration = 'auto'
      introOver()
      setOver(true)
    }
    const arrive = () => {
      clearTimeout(timer)
      setLit(names.length)
      const flights = land(cover)
      page.dataset.intro = 'land'
      if (!flights.length) return leave()
      timer = setTimeout(leave, LANDING_MS)
    }
    const step = () => {
      if (count < Math.floor(share * names.length)) setLit(++count)
      timer = count < names.length ? setTimeout(step, STEP_MS) : setTimeout(arrive, 260)
    }
    // any sign of impatience skips ahead, and a second press ends it. Shortcuts like command R aren't one.
    const skip = (event: Event) => {
      if (event instanceof KeyboardEvent && (event.metaKey || event.ctrlKey || event.altKey || event.key === 'Shift')) return
      if (page.dataset.intro !== 'land') arrive()
      else if (event.type === 'keydown' || event.type === 'pointerdown') leave()
    }
    const begin = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', begin)
      const run = Number(cover.querySelector('.intro-wheel')?.getAnimations()[0]?.currentTime ?? ASSEMBLY_MS)
      timer = setTimeout(step, Math.max(0, ASSEMBLY_MS - run))
    }

    load((now) => {
      share = Math.max(share, now)
    })
    // everything it listens to ends with it, or the page would keep replaying the landing
    const { signal } = listening
    for (const sign of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(sign, skip, { passive: true, signal })
    // opened in a background tab, it waits to be looked at
    document.addEventListener('visibilitychange', begin, { signal })
    begin()
    return stop
  }, [names])

  if (over) return null
  return (
    <div ref={overlay} aria-hidden className="intro" style={{ '--share': lit / names.length }}>
      <div className="intro-wheel">
        <div className="intro-turn">
          {names.map((name, index) => {
            const wide = place(index, names.length, 1)
            const narrow = place(index, names.length, 2)
            return (
              <div
                key={name}
                data-lit={(rows === 1 ? wide : narrow).order < lit || undefined}
                className="intro-spoke"
                style={{ '--wide': `${wide.turn}deg`, '--wide-order': wide.order, '--narrow': `${narrow.turn}deg`, '--narrow-order': narrow.order }}
              >
                <div className="intro-tile">
                  <Logo name={name} size={26} />
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="intro-picture">
        <div>{avatar && <img src={avatar} alt="" />}</div>
        <svg viewBox="0 0 114 114" aria-hidden>
          <circle cx="57" cy="57" r="55" />
          <circle cx="57" cy="57" r="55" pathLength="1" />
        </svg>
      </div>
    </div>
  )
}

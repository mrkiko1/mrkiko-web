import { type RefObject, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { clock } from '../discord/activity'
import { Tip } from '../tips/tip'
import { type Controls, Position, Transport } from './controls'
import './dock.css'
import { coverOf, songAt } from './songs'

const SIDE = 64

/** The player in short. It comes up from below once the card has scrolled away, and leaves when the card is back. */
export function Dock({ card, slot, way, controls }: { card: RefObject<HTMLElement | null>; slot: number; way: 0 | 1 | -1; controls: Controls }) {
  const [ready, setReady] = useState(false)
  const [on, setOn] = useState(false)

  useEffect(() => {
    setReady(true)
    if (!card.current) return
    const observer = new IntersectionObserver(([entry]) => entry && setOn(!entry.isIntersecting && entry.boundingClientRect.top < 0), {
      // while the buttons on the card can still be reached, the dock would only be in the way
      rootMargin: '-72px 0px 0px 0px',
    })
    observer.observe(card.current)
    return () => observer.disconnect()
  }, [card])

  if (!ready) return null
  const { time, length } = controls
  const { title, artist } = songAt(slot)
  const near = [slot - 1, slot, slot + 1]
  return createPortal(
    <section aria-label="Player" inert={!on} data-on={on || undefined} className="dock corner-apple ring">
      <div aria-hidden className="grain absolute inset-0 -z-1 opacity-30">
        {near.map((at) => (
          <img key={at} src={songAt(at).glow} alt="" data-now={at === slot || undefined} className="dock-glow" />
        ))}
      </div>
      <Tip
        label="Back to the player"
        className="corner-apple edge size-16 shrink-0 [--corner:var(--corner-control)] [--edge:rgb(255_255_255/0.19)]"
        onClick={() => {
          const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
          card.current?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
        }}
      >
        <span className="absolute inset-0 transition-[translate] duration-900 ease-smooth" style={{ translate: `${-slot * SIDE}px` }}>
          {near.map((at) => (
            <img
              key={at}
              src={coverOf(songAt(at))}
              alt=""
              width={SIDE}
              height={SIDE}
              draggable={false}
              className="absolute top-0 size-16 max-w-none"
              style={{ left: at * SIDE }}
            />
          ))}
        </span>
      </Tip>
      <div className="flex h-16 min-w-0 flex-1 flex-col justify-between" style={{ '--way': way }}>
        <div key={slot} className={way ? 'animate-[words-in_520ms_var(--ease-smooth)_backwards]' : ''}>
          <p className="truncate leading-5 font-semibold tracking-tight">{title}</p>
          <p className="truncate text-sm leading-4.5 text-white/80">{artist}</p>
        </div>
        <div className="dock-song">
          <span>{clock(time * 1000)}</span>
          <Position controls={controls} />
          <span>-{clock((length - time) * 1000)}</span>
        </div>
      </div>
      <Transport controls={controls} small className="-mr-0.5" />
    </section>,
    document.body,
  )
}

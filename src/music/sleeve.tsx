import { type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { settled } from '../intro/ready'
import { coverOf, songAt, stillOf } from './songs'
import { useTilt } from './tilt'

// how long a slide takes, as in duration-900 below
const GLIDE_MS = 900
// how many places wait on either side, for somebody skipping faster than they slide
const REACH = 5
// how far a finger has to pull before the song changes
const PULL = 48

/** The song that was just skipped away from, with the picture it showed if it was showing one. */
export type Left = { slot: number; picture: string | undefined }

/**
 * Every song has its place in one long strip, as wide as the frame: its cover, and beside that its picture if it moves. A skip
 * slides the strip one place, and the frame takes the width of what comes in. The one video lies over the current place.
 */
export function Sleeve({
  slot,
  wide,
  ready,
  started,
  left,
  onPress,
  onSkip,
  children,
}: {
  slot: number
  /** The current song shows its video, or is about to. */
  wide: boolean
  /** Its video has a frame to show. */
  ready: boolean
  started: boolean
  left: Left | undefined
  onPress: () => void
  onSkip: (way: 1 | -1) => void
  /** The video. */
  children: ReactNode
}) {
  const strip = useRef<HTMLDivElement>(null)
  const film = useRef<HTMLDivElement>(null)
  const print = useRef<HTMLDivElement>(null)
  useTilt(print)
  const pull = useRef({ from: 0, by: 0, held: false })
  // the next covers can wait until the page is there
  const [reach, setReach] = useState(0)
  useEffect(() => {
    settled.then(() => setReach(REACH))
  }, [])

  // the strip's places are new elements or slide by themselves; the one video has to be sent in from the side
  const before = useRef(slot)
  useLayoutEffect(() => {
    const way = Math.sign(slot - before.current)
    before.current = slot
    if (!way || !film.current) return
    const easing = getComputedStyle(film.current).getPropertyValue('--ease-smooth')
    film.current.animate({ translate: [`${way * 100}% 0`, '0 0'] }, { duration: GLIDE_MS, easing, composite: 'add' })
  }, [slot])

  const move = (by: number) => {
    strip.current?.style.setProperty('--pull', `${by}px`)
    strip.current?.toggleAttribute('data-held', by !== 0)
  }
  const grab = (event: PointerEvent) => {
    pull.current = { from: event.clientX, by: 0, held: event.pointerType === 'touch' }
  }
  const drag = (event: PointerEvent) => {
    if (!pull.current.held) return
    pull.current.by = event.clientX - pull.current.from
    move(pull.current.by)
  }
  const drop = () => {
    const { by, held } = pull.current
    pull.current.held = false
    if (!held) return
    move(0)
    if (Math.abs(by) > PULL) onSkip(by < 0 ? 1 : -1)
  }

  const glide = 'transition-[translate] duration-900 ease-smooth group-data-held:transition-none'
  return (
    <div ref={print} className="sleeve shrink-0 max-md:mx-auto">
      <div
        className={`sleeve-frame corner-apple edge [--corner:var(--corner-inner)] [--edge:rgb(255_255_255/0.19)] ${wide ? 'w-[min(356px,100cqw)]' : 'w-[200px]'}`}
      >
        <div className="sleeve-depth">
          <div ref={strip} className="group relative h-[200px] overflow-clip">
            {Array.from({ length: reach * 2 + 1 }, (_, i) => slot - reach + i).map((at) => {
              const song = songAt(at)
              const gone = left && at === left.slot && at !== slot ? left : undefined
              const picture = gone ? gone.picture : song.moves ? stillOf(song) : undefined
              const showing = at === slot ? wide : gone ? Boolean(gone.picture) : started && song.moves
              return (
                <div key={at} className={`absolute inset-0 overflow-clip ${glide}`} style={{ translate: `calc(${(at - slot) * 100}% + var(--pull, 0px))` }}>
                  <div className={`absolute inset-0 ${glide} ${showing ? '-translate-x-full' : ''}`}>
                    <img src={coverOf(song)} alt="" decoding="async" draggable={false} className="size-full object-cover" />
                    {picture && (
                      <img src={picture} alt="" decoding="async" draggable={false} className="absolute top-0 left-full size-full bg-black object-contain" />
                    )}
                  </div>
                </div>
              )
            })}
            <div ref={film} className={`absolute inset-0 ${glide} ${ready && songAt(slot).moves ? '' : 'invisible'}`} style={{ translate: 'var(--pull, 0px)' }}>
              <div className={`size-full bg-black ${glide} ${wide ? '' : 'translate-x-full'}`}>{children}</div>
            </div>
          </div>
        </div>
        <span aria-hidden className="sleeve-gloss" />
        {/* the play button next to it does the same for keyboards and screen readers */}
        <button
          type="button"
          aria-hidden
          tabIndex={-1}
          className="absolute inset-0 z-2 touch-pan-y"
          onPointerDown={grab}
          onPointerMove={drag}
          onPointerUp={drop}
          onPointerCancel={drop}
          onClick={() => Math.abs(pull.current.by) < 8 && onPress()}
        />
      </div>
    </div>
  )
}

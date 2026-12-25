import { type PointerEvent, type Ref, useEffect, useRef, useState } from 'react'
import { settled } from '../intro/ready'
import { coverOf, songAt } from './songs'
import { useTilt } from './tilt'

// the cover's side, and how many covers wait on either side of it, for somebody skipping faster than they slide
const SIDE = 200
const REACH = 5
// how far a finger has to pull before the song changes
const PULL = 48

/**
 * The covers lie in one long strip with the video at its side. One frame looks at them: it slides along the strip when the song
 * changes, and over to the video when that is wanted, taking its width.
 */
export function Sleeve({
  slot,
  showing,
  stage,
  pressable,
  onPress,
  onSkip,
}: {
  slot: number
  showing: boolean
  stage: Ref<HTMLDivElement>
  pressable: boolean
  onPress: () => void
  onSkip: (way: 1 | -1) => void
}) {
  const covers = useRef<HTMLDivElement>(null)
  const print = useRef<HTMLDivElement>(null)
  useTilt(print)
  const pull = useRef({ from: 0, by: 0, held: false })
  // the next covers can wait until the page is there
  const [reach, setReach] = useState(0)
  useEffect(() => {
    settled.then(() => setReach(REACH))
  }, [])

  const move = (to: string) => {
    if (covers.current) covers.current.style.cssText = to
  }
  const grab = (event: PointerEvent) => {
    pull.current = { from: event.clientX, by: 0, held: event.pointerType === 'touch' }
  }
  const drag = (event: PointerEvent) => {
    if (!pull.current.held) return
    pull.current.by = event.clientX - pull.current.from
    if (!showing) move(`translate: ${-slot * SIDE + pull.current.by}px; transition: none`)
  }
  const drop = () => {
    const { by, held } = pull.current
    pull.current.held = false
    if (!held) return
    move(`translate: ${-slot * SIDE}px`)
    if (Math.abs(by) > PULL) onSkip(by < 0 ? 1 : -1)
  }

  const glide = 'duration-900 ease-smooth'
  return (
    <div ref={print} className="sleeve shrink-0 max-md:mx-auto">
      <div
        className={`sleeve-frame corner-apple edge [--corner:var(--corner-inner)] [--edge:rgb(255_255_255/0.19)] ${showing ? 'w-[min(356px,100cqw)]' : 'w-[200px]'}`}
      >
        <div className="sleeve-depth">
          <div className={`flex h-[200px] w-max transition-[translate] ${glide} ${showing ? '-translate-x-[200px]' : ''}`}>
            <div className="relative size-[200px] overflow-clip">
              <div ref={covers} className={`transition-[translate] ${glide}`} style={{ translate: `${-slot * SIDE}px` }}>
                {Array.from({ length: reach * 2 + 1 }, (_, i) => slot - reach + i).map((at) => (
                  <img
                    key={at}
                    src={coverOf(songAt(at))}
                    alt=""
                    width={SIDE}
                    height={SIDE}
                    decoding="async"
                    draggable={false}
                    className="absolute top-0 size-[200px] max-w-none object-cover"
                    style={{ left: at * SIDE }}
                  />
                ))}
              </div>
            </div>
            {/* only the mouse is kept off, and only while it plays: a phone may need a tap on the video to start */}
            <div ref={stage} className={`h-[200px] w-[min(356px,100cqw)] bg-black [&_iframe]:size-full ${pressable ? 'pointer-events-none' : ''}`} />
          </div>
        </div>
        <span aria-hidden className="sleeve-gloss" />
        {pressable && (
          // the play button next to it does the same for keyboards and screen readers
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
        )}
      </div>
    </div>
  )
}

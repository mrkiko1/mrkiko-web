import { Dialog } from '@base-ui/react/dialog'
import { Cross2Icon } from '@radix-ui/react-icons'
import { type RefObject, useLayoutEffect, useRef } from 'react'
import { clock } from '../discord/activity'
import { Logo } from '../logos'
import { Tip } from '../tips/tip'
import { type Controls, Mute, Position, square, Transport, Volume } from './controls'
import { useEcho } from './echo'
import './expanded.css'
import { coverOf, largeOf, songAt } from './songs'

// how long the cover takes to grow out of the card
const GROW_MS = 620

type Props = {
  slot: number
  way: 0 | 1 | -1
  controls: Controls
  /** Where the cover grows from. */
  card: RefObject<HTMLElement | null>
  video: RefObject<HTMLVideoElement | null>
  /** The song's video has a picture to show, as on the card. */
  moving: boolean
}

/** The player over the whole page: the cover large, on a backdrop of its own colours. */
export function Expanded({ open, onOpenChange, ...props }: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  // the window itself takes the keyboard: on the song's bar, the first thing in it, a focus ring would show at once
  const popup = useRef<HTMLDivElement>(null)
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Popup ref={popup} initialFocus={popup} aria-label="Player" className="expanded">
          <Inside {...props} />
          <Dialog.Close render={<Tip label="Close" className={`${square} absolute top-3 right-3`} />}>
            <Cross2Icon className="size-5" />
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Inside({ slot, way, controls, card, video, moving }: Props) {
  const art = useRef<HTMLDivElement>(null)
  const screen = useRef<HTMLCanvasElement>(null)
  const painted = useEcho(screen, video, moving, true)
  const song = songAt(slot)
  const { time, length } = controls

  useLayoutEffect(() => {
    const from = card.current?.querySelector('.sleeve-frame')?.getBoundingClientRect()
    const to = art.current?.getBoundingClientRect()
    if (!from || !to || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-smooth')
    const [x, y] = [from.left + from.width / 2 - to.left - to.width / 2, from.top + from.height / 2 - to.top - to.height / 2]
    art.current?.animate({ translate: [`${x}px ${y}px`, '0 0'], scale: [`${from.height / to.height}`, '1'] }, { duration: GROW_MS, easing })
  }, [card])

  const arriving = way ? 'animate-[words-in_520ms_var(--ease-smooth)_backwards]' : ''
  return (
    <>
      {/* the last song's colours stay under the new ones while they fade in */}
      <div aria-hidden className="expanded-wall grain">
        {(way ? [slot - way, slot] : [slot]).map((at) => (
          <div key={at} className={way && at === slot ? 'animate-[backdrop_900ms_ease-out]' : ''}>
            {/* the cover itself, then three parts of it drifting over one another */}
            {[0, 1, 2, 3].map((part) => (
              <img key={part} src={coverOf(songAt(at))} alt="" />
            ))}
          </div>
        ))}
      </div>
      <div className="expanded-column" style={{ '--way': way }}>
        <div ref={art} aria-hidden className="expanded-art">
          {/* it steps back while the song rests, as Apple's does */}
          <div className="expanded-rest" data-resting={(!controls.playing && !controls.waiting) || undefined}>
            <div key={slot} className={`absolute inset-0 ${arriving} ${painted ? 'opacity-0' : ''}`}>
              {/* the card's cover is loaded already, and stands in until the large one is */}
              <img src={coverOf(song)} alt="" />
              <img src={largeOf(song)} alt="" />
            </div>
            <canvas ref={screen} className={painted ? '' : 'invisible'} />
          </div>
        </div>
        <div key={slot} className={`expanded-over mt-7 w-full text-center ${arriving}`}>
          <h2 className="truncate text-xl leading-7 font-semibold tracking-tight">{song.title}</h2>
          <p className="truncate leading-6 text-white/70">{song.artist}</p>
        </div>
        <div className="expanded-over mt-3 grid w-full grid-cols-[2.75rem_1fr_2.75rem] items-center gap-2 text-sm font-medium text-white/70 tabular-nums">
          <span className="text-center">{clock(time * 1000)}</span>
          <Position controls={controls} />
          <span className="text-center">-{clock((length - time) * 1000)}</span>
        </div>
        <div className="expanded-over mt-1 grid w-full grid-cols-[1fr_auto_1fr] items-center">
          {/* the slider comes out of the speaker for a mouse or a keyboard. A finger only mutes. */}
          <div className="expanded-volume pl-0.5">
            <Mute controls={controls} />
            <Volume controls={controls} className="w-20 max-sm:hidden pointer-coarse:hidden" />
          </div>
          <Transport controls={controls} small className="gap-3" />
          <Tip label="Open in Spotify" className={`${square} mr-0.5 justify-self-end`} render={<a href={song.link} />}>
            <Logo name="spotify" size={20} />
          </Tip>
        </div>
      </div>
    </>
  )
}

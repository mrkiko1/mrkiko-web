import { EnterFullScreenIcon } from '@radix-ui/react-icons'
import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react'
import { Card } from '@/components/ui/card'
import { clock } from '../discord/activity'
import { Logo } from '../logos'
import { useNear } from '../near'
import { Section } from '../section'
import { Tip } from '../tips/tip'
import { type Controls, Mute, Position, square, Transport, Volume } from './controls'
import { Dock } from './dock'
import { useEcho } from './echo'
import { Expanded } from './expanded'
import './music.css'
import type { Beat } from './beat'
import { usePulse } from './pulse'
import { type Left, Sleeve } from './sleeve'
import { type Song, songAt, stillOf } from './songs'
import { stream } from './stream'

// private windows may refuse to keep anything
const remembered = () => {
  try {
    return localStorage.getItem('volume')
  } catch {
    return null
  }
}
const remember = (volume: number) => {
  try {
    localStorage.setItem('volume', volume.toFixed(2))
  } catch {}
}

/** Full songs from our own files. A song that moves shows its video in place of the cover while it plays. */
export function Music({
  slot,
  onSlot,
  playing,
  onPlaying,
  screen,
  beat,
  onLive,
}: {
  slot: number
  onSlot: (slot: number) => void
  playing: boolean
  onPlaying: (playing: boolean) => void
  /** Where a blurred copy of the video lights the page, and whether it does. */
  screen: RefObject<HTMLCanvasElement | null>
  onLive: (live: boolean) => void
  /** Where the song's bass hits go, for the light. */
  beat: RefObject<Beat>
}) {
  const media = useRef<HTMLVideoElement>(null)
  const card = useRef<HTMLElement>(null)
  // ends the fetching of the song that is on
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])
  // the player's events can come before the next render, so they read the song from here
  const current = useRef(slot)
  // where the song should start: moved by dragging the slider before anything was loaded
  const wanted = useRef(0)
  // the slider is being held, so the song's own time doesn't move it
  const dragged = useRef(false)
  // the way the last skip went, once there was one
  const [way, setWay] = useState<0 | 1 | -1>(0)
  // the song whose picture is there to be shown
  const [shown, setShown] = useState<number>()
  // something was loaded, so the songs with a video are shown by their picture from here on
  const [started, setStarted] = useState(false)
  // the song that was just left, so it slides away looking as it did
  const [left, setLeft] = useState<Left>()
  // a song was asked for and isn't heard yet
  const [waiting, setWaiting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [time, setTime] = useState(0)
  const [exact, setExact] = useState(0)
  const [volume, setVolume] = useState(0.6)
  const [muted, setMuted] = useState(false)
  const [presses, setPresses] = useState({ back: 0, next: 0 })
  const song = songAt(slot)
  const length = exact || song.seconds

  const wide = playing && song.moves
  const moving = wide && shown === slot
  const near = useNear(card)
  // the light holds still for those who want less motion
  const live = useEcho(screen, media, moving && near && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => onLive(live), [live, onLive])
  usePulse(beat, song, media, playing)

  useEffect(() => {
    if (!media.current) return
    media.current.volume = volume
    media.current.muted = muted
  }, [volume, muted])

  // the volume somebody picked last time. Read late, because the page is built without a visitor.
  // Phones and tablets have buttons of their own for it, so there it stays at half and can only be muted.
  useEffect(() => {
    if (matchMedia('(pointer: coarse)').matches) return setVolume(0.5)
    const kept = Number(remembered() ?? Number.NaN)
    if (kept >= 0 && kept <= 1) setVolume(kept)
  }, [])

  const play = () => {
    // a skip cuts the last song off, which is no failure. A file that can't be played says so through onError.
    media.current?.play().catch((error: Error) => {
      if (error.name !== 'NotAllowedError') return
      onPlaying(false)
      setWaiting(false)
    })
  }

  /** Nothing is fetched before this, so a visitor who never presses play downloads no music. */
  const load = (at = 0) => {
    if (!media.current) return
    stop.current()
    stop.current = stream(media.current, current.current)
    media.current.currentTime = at
    setStarted(true)
    setWaiting(true)
    setFailed(false)
    play()
  }

  const loaded = () => Boolean(media.current?.getAttribute('src'))

  /** The video's frame as it is now, to slide away in its place. */
  const snapshot = () => {
    const video = media.current
    if (!video || !moving) return null
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    return canvas.toDataURL('image/jpeg', 0.8)
  }

  const go = (step: 1 | -1) => {
    setLeft({ slot: current.current, picture: wide ? (snapshot() ?? stillOf(songAt(current.current))) : undefined })
    setShown(undefined)
    current.current += step
    onSlot(current.current)
    setWay(step)
    setTime(0)
    setExact(0)
    wanted.current = 0
    dragged.current = false
    setFailed(false)
    if (!loaded()) return
    // a skip plays, so the next song comes in as it will look and doesn't change its mind on the way
    onPlaying(true)
    load()
  }

  const scrub = (to: number) => {
    dragged.current = true
    setTime(to)
  }

  // the file is only asked for the new place once the slider is let go, or a long drag would ask dozens of times
  const seek = (to: number) => {
    dragged.current = false
    setTime(to)
    wanted.current = to
    if (media.current && loaded()) media.current.currentTime = to
  }

  const toggle = () => {
    const element = media.current
    if (!element) return
    if (!loaded() || element.error) return load(wanted.current)
    if (element.paused) play()
    else {
      element.pause()
      setWaiting(false)
    }
  }

  const skip = (step: 1 | -1) => {
    setPresses(step === 1 ? { ...presses, next: presses.next + 1 } : { ...presses, back: presses.back + 1 })
    go(step)
  }

  const controls: Controls = {
    time,
    length,
    playing,
    waiting,
    volume,
    muted,
    presses,
    toggle,
    // like every player: back restarts the song first
    back: () => (time > 3 ? seek(0) : skip(-1)),
    next: () => skip(1),
    scrub,
    seek,
    setMuted,
    setVolume: (to) => {
      setVolume(to)
      remember(to)
      setMuted(false)
    },
  }

  // Space plays, arrows skip: while the player is in view or a song is on, and only when nothing else has the keyboard
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      if (document.documentElement.dataset.intro !== undefined) return
      const target = event.target instanceof Element ? event.target : document.body
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      if (event.key !== ' ' && !step) return
      if (target.closest(step ? 'input, [role=toolbar]' : 'input, a, button')) return
      const box = card.current?.getBoundingClientRect()
      if (!playing && !(box && box.bottom > 0 && box.top < innerHeight)) return
      event.preventDefault()
      if (step) skip(step)
      else toggle()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })

  return (
    <Section title="What I listen to">
      <article ref={card} className="flex sm:col-span-2">
        {/* dark glass: the page's light reaches into it, and so does a moving video */}
        <Card className={`isolate duration-700 ${live ? 'bg-black/25' : 'bg-black/55'}`}>
          {/* the last glow stays until the new one has faded in over it */}
          <div className={`grain absolute inset-0 -z-1 transition-opacity duration-700 ${live ? 'opacity-10' : 'opacity-32'}`}>
            {(way ? [slot - way, slot] : [slot]).map((at) => (
              <img
                key={at}
                src={songAt(at).glow}
                alt=""
                className={`absolute -inset-10 h-[calc(100%+80px)] w-[calc(100%+80px)] max-w-none object-cover blur-[18px] ${way && at === slot ? 'animate-[backdrop_900ms_ease-out]' : ''}`}
              />
            ))}
          </div>
          <div className="@container flex flex-col gap-3 p-3 text-white md:flex-row md:gap-4">
            <Sleeve slot={slot} wide={wide} ready={shown === slot} started={started} left={left} onPress={toggle} onSkip={skip}>
              {/* biome-ignore lint/a11y/useMediaCaption: these are songs, there are no captions to give */}
              <video
                ref={media}
                playsInline
                preload="none"
                className="size-full object-contain"
                onPlaying={() => {
                  setShown(current.current)
                  setWaiting(false)
                  onPlaying(true)
                }}
                onWaiting={(event) => !event.currentTarget.paused && setWaiting(true)}
                // a song that ends pauses too, and the next one is already on its way
                onPause={(event) => !event.currentTarget.ended && onPlaying(false)}
                onEnded={() => go(1)}
                onTimeUpdate={(event) => !dragged.current && setTime(event.currentTarget.currentTime)}
                onDurationChange={(event) => setExact(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
                onError={() => {
                  onPlaying(false)
                  setWaiting(false)
                  setFailed(true)
                }}
              />
            </Sleeve>
            <div className="flex min-w-0 grow flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="relative min-w-0 grow" style={{ '--way': way }}>
                  {way !== 0 && <Words key={slot - way} song={songAt(slot - way)} leaving />}
                  <Words key={slot} song={song} arriving={way !== 0} failed={failed} />
                </div>
                <div className="flex shrink-0 gap-3">
                  <Tip label="Expand the player" className={`${square} size-12`} onClick={() => setExpanded(true)}>
                    <EnterFullScreenIcon className="size-5" />
                  </Tip>
                  <Tip label="Open in Spotify" className={`${square} size-12`} render={<a href={song.link} />}>
                    <Logo name="spotify" size={24} />
                  </Tip>
                </div>
              </div>
              <div className="mt-auto">
                <Position controls={controls} />
                <p className="-mt-1 flex justify-between text-sm leading-5 font-medium text-white/80 tabular-nums">
                  <span>{clock(time * 1000)}</span>
                  <span>-{clock((length - time) * 1000)}</span>
                </p>
              </div>
              {/* the buttons sit on the card's padding, right and bottom, and share their middles with the two above. The right edge
                  stays put, so they don't move away from the pointer when the video slides in. */}
              <div className="flex items-center justify-between">
                {/* beside the cover the speaker lines up with the words, under it with the padding */}
                <div className="flex items-center gap-1 md:-ml-2.5">
                  <Mute controls={controls} />
                  <Volume controls={controls} className="w-20 max-sm:hidden pointer-coarse:hidden" />
                </div>
                <Transport controls={controls} className="gap-3" />
              </div>
            </div>
          </div>
        </Card>
        <Dock card={card} slot={slot} way={way} controls={controls} />
        <Expanded open={expanded} onOpenChange={setExpanded} slot={slot} way={way} controls={controls} card={card} video={media} moving={moving} />
      </article>
    </Section>
  )
}

/** A song's title and artist. The last song's leave while the next one's arrive, the artist a little later than the title. */
function Words({ song, arriving, leaving, failed }: { song: Song; arriving?: boolean; leaving?: boolean; failed?: boolean }) {
  const move = (delay: number): CSSProperties => ({
    ...(arriving && { animation: `words-in 620ms ${delay + 60}ms var(--ease-smooth) backwards` }),
    ...(leaving && { animation: `words-out 340ms ${delay}ms var(--ease-smooth) forwards` }),
  })
  return (
    <div aria-hidden={leaving} className={leaving ? 'pointer-events-none absolute inset-x-0 top-0' : ''}>
      <h3 className="truncate text-xl leading-7 font-semibold tracking-tight" style={move(0)}>
        {song.title}
      </h3>
      <p className="truncate leading-6 text-white/80" style={move(50)}>
        {failed ? "This one didn't play. Try the next, or open it in Spotify." : song.artist}
      </p>
    </div>
  )
}

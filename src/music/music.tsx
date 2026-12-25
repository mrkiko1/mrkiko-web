import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react'
import { Card } from '@/components/ui/card'
import { clock } from '../discord/activity'
import { Logo } from '../logos'
import { useNear } from '../near'
import { Section } from '../section'
import { Tip } from '../tips/tip'
import { type Controls, Mute, Position, Transport, Volume } from './controls'
import { Dock } from './dock'
import { useEcho } from './echo'
import './music.css'
import { Sleeve } from './sleeve'
import { type Song, songAt } from './songs'
import { ENDED, loadYoutube, PAUSED, PLAYING, type Player } from './youtube'

// how long YouTube shows its title and buttons once a song starts
const OVERLAY_MS = 4200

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

/** Full songs, played by YouTube's own player. The cover is in view whenever YouTube would draw on the video. */
export function Music({
  slot,
  onSlot,
  playing,
  onPlaying,
  screen,
  onLive,
}: {
  slot: number
  onSlot: (slot: number) => void
  playing: boolean
  onPlaying: (playing: boolean) => void
  /** Where a blurred copy of the video lights the page, and whether it does. */
  screen: RefObject<HTMLDivElement | null>
  onLive: (live: boolean) => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const player = useRef<Player>(null)
  const card = useRef<HTMLElement>(null)
  // the player's events outlive the render that made them, so they read the song from here
  const current = useRef(slot)
  // where the song should start: moved by dragging the slider before the player exists
  const wanted = useRef(0)
  // the way the last skip went, once there was one
  const [way, setWay] = useState<0 | 1 | -1>(0)
  // cover, until the first press; then the player, for good
  const [phase, setPhase] = useState<'cover' | 'loading' | 'player'>('cover')
  // a song was asked for and isn't heard yet
  const [waiting, setWaiting] = useState(false)
  // nothing of YouTube's is drawn on the video, so the frame can slide over to it
  const [clear, setClear] = useState(false)
  // the browser wants a tap on the video itself before it plays, as phones may
  const [stuck, setStuck] = useState(false)
  // counts the starts and seeks that bring YouTube's overlay up
  const [starts, setStarts] = useState(0)
  const fresh = useRef(true)
  const [failed, setFailed] = useState(false)
  const [time, setTime] = useState(0)
  const [exact, setExact] = useState(0)
  const [volume, setVolume] = useState(0.6)
  const [muted, setMuted] = useState(false)
  const [presses, setPresses] = useState({ back: 0, next: 0 })
  const song = songAt(slot)
  const length = exact || song.seconds

  const near = useNear(card)
  const live = useEcho(screen, player, song, playing, near && starts > 0)
  useEffect(() => onLive(live), [live, onLive])

  useEffect(() => () => player.current?.destroy(), [])

  useEffect(() => {
    player.current?.setVolume(muted ? 0 : volume * 100)
  }, [volume, muted])

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      const at = player.current?.getCurrentTime() ?? 0
      setTime(at)
      setExact(player.current?.getDuration() ?? 0)
    }, 200)
    return () => clearInterval(timer)
  }, [playing])

  // the volume somebody picked last time. Read late, because the page is built without a visitor.
  useEffect(() => {
    const kept = Number(remembered() ?? Number.NaN)
    if (kept >= 0 && kept <= 1) setVolume(kept)
  }, [])

  const go = (step: 1 | -1) => {
    current.current += step
    onSlot(current.current)
    setWay(step)
    fresh.current = true
    setTime(0)
    setExact(0)
    wanted.current = 0
    setStuck(false)
    setFailed(false)
    const next = songAt(current.current)
    if (player.current) setWaiting(true)
    player.current?.loadVideoById(next.youtube)
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: every new song brings the overlay back
  useEffect(() => {
    setClear(false)
    if (!playing) return
    const timer = setTimeout(() => setClear(true), OVERLAY_MS)
    return () => clearTimeout(timer)
  }, [playing, slot, starts])

  const start = async () => {
    if (!stage.current || phase === 'loading') return
    setPhase('loading')
    setWaiting(true)
    try {
      const { Player } = await loadYoutube()
      const spot = document.createElement('div')
      stage.current.replaceChildren(spot)
      new Player(spot, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        videoId: songAt(current.current).youtube,
        playerVars: { controls: 0, playsinline: 1, rel: 0, disablekb: 1, fs: 0 },
        events: {
          onReady: ({ target }) => {
            player.current = target
            target.setVolume(muted ? 0 : volume * 100)
            // read now: the song may have been skipped or moved while the player loaded
            target.loadVideoById(songAt(current.current).youtube, wanted.current)
            setTimeout(() => {
              setStuck(fresh.current)
              if (fresh.current) setWaiting(false)
            }, 3000)
            setPhase('player')
          },
          // captions come up here or once it plays, whichever is later
          onApiChange: ({ target }) => target.unloadModule?.('captions'),
          onStateChange: ({ data }) => {
            if (data === PLAYING) {
              player.current?.unloadModule?.('captions')
              onPlaying(true)
              setWaiting(false)
              setStuck(false)
              if (fresh.current) setStarts((count) => count + 1)
              fresh.current = false
            }
            // between two songs YouTube reports a pause nobody asked for
            if (data === PAUSED && !fresh.current) onPlaying(false)
            if (data === ENDED) go(1)
          },
          onError: () => {
            onPlaying(false)
            setWaiting(false)
            setFailed(true)
          },
        },
      })
    } catch {
      setPhase('cover')
      setWaiting(false)
      setFailed(true)
    }
  }

  const seek = (to: number) => {
    setTime(to)
    wanted.current = to
    if (!player.current) return
    player.current.seekTo(to, true)
    // YouTube shows its overlay after a seek too
    fresh.current = true
    setClear(false)
  }

  const toggle = () => {
    setFailed(false)
    if (phase === 'cover') return void start()
    if (playing) {
      player.current?.pauseVideo()
      onPlaying(false)
    } else player.current?.playVideo()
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
            <Sleeve slot={slot} showing={clear || stuck} stage={stage} pressable={!stuck} onPress={toggle} onSkip={skip} />
            <div className="flex min-w-0 grow flex-col">
              <div className="flex items-start justify-between gap-3">
                <div className="relative min-w-0 grow" style={{ '--way': way }}>
                  {way !== 0 && <Words key={slot - way} song={songAt(slot - way)} leaving />}
                  <Words key={slot} song={song} arriving={way !== 0} failed={failed} />
                </div>
                <Tip
                  label="Open in Spotify"
                  className="-mt-1.5 -mr-1.5 flex size-10 shrink-0 items-center justify-center rounded-(--corner-control) pointer-coarse:size-11"
                  render={<a href={song.link} />}
                >
                  <Logo name="spotify" size={24} />
                </Tip>
              </div>
              <div className="mt-auto">
                <Position controls={controls} />
                <p className="-mt-1 flex justify-between text-sm leading-5 font-medium text-white/80 tabular-nums">
                  <span>{clock(time * 1000)}</span>
                  <span>-{clock((length - time) * 1000)}</span>
                </p>
              </div>
              {/* measured from the right, which stays put, so the buttons don't move away from the pointer when the video slides in */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center md:grid-cols-[1fr_auto_min((100cqw-216px)/2-88px,100cqw-548px)]">
                <Transport controls={controls} className="col-start-2 gap-3" />
                <div className="flex items-center justify-end gap-1 max-sm:hidden">
                  <Mute controls={controls} />
                  <Volume controls={controls} className="w-20" />
                </div>
              </div>
            </div>
          </div>
        </Card>
        <Dock card={card} slot={slot} way={way} controls={controls} />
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
    <div aria-hidden={leaving} className={leaving ? 'absolute inset-x-0 top-0' : ''}>
      <h3 className="truncate text-xl leading-7 font-semibold tracking-tight" style={move(0)}>
        {song.title}
      </h3>
      <p className="truncate leading-6 text-white/80" style={move(50)}>
        {failed ? "This one didn't play. Try the next, or open it in Spotify." : song.artist}
      </p>
    </div>
  )
}

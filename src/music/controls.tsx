import { cn } from 'cn'
import type { ReactNode } from 'react'
import { Slider } from '@/components/ui/slider'
import { Tip } from '../tips/tip'
import { PlayGlyph, SkipGlyph, SpeakerGlyph } from './icons'

/** What the player's buttons know and do, for the card and for the dock. */
export type Controls = {
  time: number
  length: number
  playing: boolean
  waiting: boolean
  volume: number
  muted: boolean
  presses: { back: number; next: number }
  toggle: () => void
  back: () => void
  next: () => void
  seek: (to: number) => void
  setVolume: (to: number) => void
  setMuted: (muted: boolean) => void
}

const button =
  'flex size-12 shrink-0 items-center justify-center rounded-full [transition:scale_320ms_var(--ease-pop),background-color_200ms] hover:bg-white/10 active:scale-86 active:bg-white/20 active:[transition:scale_120ms_ease-out,background-color_60ms]'

export function Transport({ controls, small, className }: { controls: Controls; small?: boolean; className?: string }) {
  const { playing, waiting, presses, back, next, toggle } = controls
  const size = small ? 'size-11' : ''
  return (
    <div className={cn('flex items-center', className)}>
      <Tip label="Back" aria-keyshortcuts="ArrowLeft" className={cn(button, size)} onClick={back}>
        <SkipGlyph back presses={presses.back} />
      </Tip>
      <Tip label={playing ? 'Pause' : waiting ? 'Loading' : 'Play'} aria-keyshortcuts="Space" className={cn(button, small ? size : 'size-14')} onClick={toggle}>
        <PlayGlyph state={waiting ? 'wait' : playing ? 'pause' : 'play'} />
      </Tip>
      <Tip label="Next" aria-keyshortcuts="ArrowRight" className={cn(button, size)} onClick={next}>
        <SkipGlyph presses={presses.next} />
      </Tip>
    </div>
  )
}

export function Position({ controls: { time, length, seek } }: { controls: Controls }): ReactNode {
  return <Slider label="Position in the song" value={Math.min(time, length)} max={length} step={0.1} onValueChange={seek} />
}

export function Mute({ controls: { muted, volume, setMuted }, className }: { controls: Controls; className?: string }) {
  return (
    <Tip label={muted ? 'Unmute' : 'Mute'} className={cn(button, 'size-10', className)} onClick={() => setMuted(!muted)}>
      <SpeakerGlyph level={muted ? 0 : volume} />
    </Tip>
  )
}

export function Volume({ controls: { muted, volume, setVolume }, className }: { controls: Controls; className?: string }) {
  return <Slider label="Volume" className={cn(className)} value={muted ? 0 : volume} max={1} step={0.01} onValueChange={setVolume} />
}

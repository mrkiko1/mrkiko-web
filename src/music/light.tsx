import { type RefObject, useEffect, useRef } from 'react'
import type { Beat } from './beat'
import { type Flow, startFlow } from './flow'
import './light.css'
import { songAt } from './songs'

/** The song's light at the top of the page: its cover's colours, flowing like a fluid. `screen` is where the video adds its own, if it moves. */
export function Light({
  slot,
  playing,
  live,
  screen,
  beat,
}: {
  slot: number
  playing: boolean
  live: boolean
  screen: RefObject<HTMLCanvasElement | null>
  beat: RefObject<Beat>
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const flow = useRef<Flow>(null)

  useEffect(() => {
    if (canvas.current) flow.current = startFlow(canvas.current, beat)
    return () => flow.current?.stop()
  }, [beat])
  useEffect(() => flow.current?.show(songAt(slot).glow), [slot])
  useEffect(() => flow.current?.play(playing, live), [playing, live])

  return (
    <div aria-hidden data-live={live || undefined} className="light">
      <canvas ref={canvas} />
      <div className="light-screen grain">
        <canvas ref={screen} width={64} height={36} />
      </div>
    </div>
  )
}

import { previews } from '@me/files'
import { useEffect, useRef, useState } from 'react'
import type { Project } from './content'
import { useNear } from './near'
import './previews.css'

const file = (name: string) => previews[`./previews/${name}`]

// long enough for the film to fade back into the picture
const FADE_MS = 260

/**
 * A picture of the real thing, which turns into a film while its card is hovered or focused, or on a touch screen while it is in
 * the middle of it. The film starts on that very picture. Far off screen neither of them exists.
 */
export function Preview({ file: name, width, height, shows }: Project['preview']) {
  const frame = useRef<HTMLDivElement>(null)
  const near = useNear(frame)
  const [wanted, setWanted] = useState(false)
  const [film, setFilm] = useState<'none' | 'loading' | 'playing'>('none')

  useEffect(() => {
    const element = frame.current
    const card = element?.closest('article')
    if (!element || !card || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const listening = new AbortController()
    const { signal } = listening

    if (matchMedia('(hover: hover)').matches) {
      card.addEventListener('pointerenter', () => setWanted(true), { signal })
      card.addEventListener('pointerleave', () => setWanted(false), { signal })
      card.addEventListener('focusin', (event) => event.target instanceof Element && event.target.matches(':focus-visible') && setWanted(true), { signal })
      card.addEventListener('focusout', () => setWanted(card.matches(':hover')), { signal })
      return () => listening.abort()
    }
    // no films over a connection somebody pays for by the megabyte
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    const middle = new IntersectionObserver(([entry]) => setWanted(Boolean(entry?.isIntersecting)), { rootMargin: '-30% 0px', threshold: 0.6 })
    middle.observe(element)
    return () => middle.disconnect()
  }, [])

  // the film leaves the page once it has faded, and gives its memory back
  const playing = wanted && near
  useEffect(() => {
    if (playing) return setFilm((now) => (now === 'none' ? 'loading' : now))
    const timer = setTimeout(() => setFilm('none'), FADE_MS)
    return () => clearTimeout(timer)
  }, [playing])

  return (
    <div ref={frame} className="preview corner-apple edge bg-background [--corner:var(--corner-inner)]" style={{ aspectRatio: `${width} / ${height}` }}>
      {near && (
        <img src={file(`${name}.avif`)} alt={shows} width={width} height={height} decoding="async" draggable={false} className="size-full object-cover" />
      )}
      <noscript>
        <img src={file(`${name}.avif`)} alt={shows} width={width} height={height} className="size-full object-cover" />
      </noscript>
      {near && film !== 'none' && (
        <video
          muted
          loop
          autoPlay
          playsInline
          disablePictureInPicture
          aria-hidden
          tabIndex={-1}
          data-on={(playing && film === 'playing') || undefined}
          onPlaying={() => setFilm('playing')}
          className="absolute inset-0 size-full object-cover"
        >
          <source src={file(`${name}.av1.mp4`)} type='video/mp4; codecs="av01.0.08M.10"' />
          <source src={file(`${name}.hevc.mp4`)} type='video/mp4; codecs="hvc1.2.4.L123.B0"' />
        </video>
      )}
    </div>
  )
}

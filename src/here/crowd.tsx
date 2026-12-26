import { useEffect, useRef, useState } from 'react'
import './here.css'
import { startPointers } from './pointers'

/** The others' pointers, their places on the scrollbar, and how many people they are. Only for those who joined (here.tsx). */
export default function Crowd() {
  const layer = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const [{ others, colour }, setHere] = useState<{ others: number; colour: string | undefined }>({ others: 0, colour: undefined })
  useEffect(() => {
    if (layer.current && rail.current) return startPointers(layer.current, rail.current, (count, colour) => setHere({ others: count - 1, colour }))
  }, [])
  return (
    <>
      <div ref={layer} aria-hidden className="pointers" />
      {/* where on the page everybody is, right next to the scrollbar */}
      <div ref={rail} aria-hidden className="rail" />
      {others > 0 && (
        <p role="status" className="here corner-apple ring [--corner:var(--corner-control)]">
          {/* your own pointer, in the colour the others see it in */}
          {colour && (
            <svg aria-hidden viewBox="0 0 16 16" style={{ color: colour }}>
              <path d="M1.5 1.5 6.2 14l2.2-5.6L14 6.2Z" fill="currentColor" />
            </svg>
          )}
          <span className="tabular-nums">{others === 1 ? 'You and 1 other' : `You and ${others} others`}</span>
        </p>
      )}
    </>
  )
}

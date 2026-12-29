// Solid, round cornered player glyphs in the manner of Apple's. Radix only has outlines of these.
// The rounding is a stroke in the fill's own colour. They are centred by eye: a triangle carries its weight at its flat side, so
// it sits a little past the middle towards its point.

const solid = { fill: 'currentColor', stroke: 'currentColor', strokeLinejoin: 'round', strokeLinecap: 'round' } as const

/** Play, pause and a spinner sit on top of each other and trade places. */
export function PlayGlyph({ state }: { state: 'play' | 'pause' | 'wait' }) {
  const look = (own: typeof state) =>
    `col-start-1 row-start-1 size-10 [transition:scale_300ms_var(--ease-pop),opacity_160ms_ease-out,filter_200ms_ease-out] ${own === state ? '' : 'scale-40 opacity-0 blur-[4px]'}`
  return (
    <span className="grid">
      <svg aria-hidden viewBox="0 0 40 40" className={look('play')} {...solid} strokeWidth="4">
        <path d="M11 8.5v23L31.5 20z" />
      </svg>
      <svg aria-hidden viewBox="0 0 40 40" className={look('pause')} {...solid} strokeWidth="3">
        <path d="M11.5 8.500h4.500v23h-4.500zM24 8.500h4.500v23h-4.500z" />
      </svg>
      {/* a skip often loads before anybody could notice, so the spinner holds back for a moment */}
      <span className={`${look('wait')} ${state === 'wait' ? 'delay-250' : ''}`}>
        <Spinner on={state === 'wait'} />
      </span>
    </span>
  )
}

/** Apple's eight spokes. */
export function Spinner({ on }: { on: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 40 40"
      className={on ? 'animate-[spokes_800ms_steps(8)_infinite]' : ''}
      stroke="currentColor"
      strokeWidth="3.6"
      strokeLinecap="round"
    >
      {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (
        <path key={turn} d="M20 8.500v6" transform={`rotate(${turn} 20 20)`} opacity={0.2 + (turn / 315) * 0.8} />
      ))}
    </svg>
  )
}

/** Two arrows. Each press sends them on by one: a new one grows in behind, the front one shrinks away. */
export function SkipGlyph({ back, presses }: { back?: boolean; presses: number }) {
  const moving = presses > 0
  return (
    <svg key={presses} aria-hidden viewBox="0 0 40 24" className={`h-6 w-10 overflow-visible ${back ? '-scale-x-100' : ''}`} {...solid} strokeWidth="3">
      <g transform="translate(1.75 0)">
        {moving && <path d="M5 5.500v13L17 12z" className="origin-[5px_12px] animate-[skip-in_380ms_var(--ease-glide)]" />}
        <path d="M5 5.500v13L17 12z" className={moving ? 'animate-[skip-on_380ms_var(--ease-glide)_forwards]' : ''} />
        <path d="M21.5 5.500v13l12-6.500z" className={moving ? 'origin-[35px_12px] animate-[skip-out_380ms_var(--ease-glide)_forwards]' : ''} />
      </g>
    </svg>
  )
}

export function SpeakerGlyph({ level }: { level: number }) {
  // each wave springs out of the speaker once the volume reaches it
  const wave = (on: boolean) => `origin-[8px_12px] [transition:scale_300ms_var(--ease-pop),opacity_160ms_ease-out] ${on ? '' : 'scale-60 opacity-0'}`
  return (
    <svg aria-hidden viewBox="0 0 28 24" className="h-5 w-6 overflow-visible" {...solid} strokeWidth="2">
      <g transform="translate(1.75 0)">
        <path d="M3 9.500h3.500l5-4.200v13.400l-5-4.200H3z" />
        <g fill="none" strokeWidth="2.2">
          <path d="m17 9 6 6m0-6-6 6" className={wave(level === 0)} />
          <path d="M15.8 9.300a4 4 0 0 1 0 5.4" className={wave(level > 0)} />
          <path d="M19 6.500a8 8 0 0 1 0 11" className={wave(level > 0.5)} />
        </g>
      </g>
    </svg>
  )
}

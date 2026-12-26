import { lazy, Suspense, useEffect, useState } from 'react'
import { settled } from '../intro/ready'
import { choose, useChoice } from './choice'
import './here.css'

// its code is only fetched after a yes, and nothing before that connects to anything
const Crowd = lazy(() => import('./crowd'))

// after the intro, once there was a moment to look at the page
const ASK_AFTER_MS = 1800

/** Other people on the page, for those who want to share where they are. Everybody is asked once, and a no switches all of it off. */
export function Here() {
  const choice = useChoice()
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    if (choice !== null) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let gone = false
    settled.then(() => {
      if (!gone) timer = setTimeout(() => setAsking(true), ASK_AFTER_MS)
    })
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [choice])

  if (choice === 'yes')
    return (
      <Suspense>
        <Crowd />
      </Suspense>
    )
  if (choice !== null || !asking) return null
  return (
    <section aria-labelledby="ask" className="ask corner-apple ring [--corner:var(--corner-inner)]">
      <div className="px-1 pt-0.5">
        <h2 id="ask" className="font-semibold">
          See who else is here?
        </h2>
        <p className="mt-0.5 text-sm leading-5 text-muted-foreground">
          {/* phones have no cursor, so they share and see only the place */}
          <span className="[@media(hover:none)]:hidden">You see other people's cursors and where they are on the page, and they see yours.</span>
          <span className="[@media(hover:hover)]:hidden">You see where other people are on the page, and they see where you are.</span> No names, and nothing is
          saved.
        </p>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button type="button" className="ask-button bg-white/10 hover:bg-white/16" onClick={() => choose('no')}>
          No thanks
        </button>
        <button type="button" className="ask-button bg-foreground text-background hover:bg-white" onClick={() => choose('yes')}>
          Join
        </button>
      </div>
    </section>
  )
}

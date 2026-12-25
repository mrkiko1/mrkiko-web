import { content } from '@me/content'
import { avatar as saved } from '@me/files'
import { useEffect, useState } from 'react'
import { discordReady } from '../intro/ready'
import { Tip } from '../tips/tip'
import type { Presence, Status } from './presence'
import { colors } from './status'

const names: Record<Status, string> = { online: 'Online', mobile: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', offline: 'Offline', streaming: 'Streaming' }

// how long the page waits for Discord before it shows the saved picture
const PATIENCE_MS = 2500

/** The live picture, null until it can be shown. The saved one only stands in when Discord has none or doesn't answer. */
export function useAvatar(presence: Presence | null) {
  const live = useLoaded(presence?.avatar)
  const [late, setLate] = useState(!content.discord)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), PATIENCE_MS)
    return () => clearTimeout(timer)
  }, [])
  return live ?? (late || (presence && !presence.avatar) ? saved : null)
}

/** Discord's 56px avatar: the picture, its decoration at 1.2 times the size, and the status in the corner. */
export function Picture({ avatar, presence }: { avatar: string | null; presence: Presence | null }) {
  const decoration = useLoaded(presence ? presence.decoration : content.discord ? null : content.decoration)
  // the intro waits until both really move, so a gif gets to play in it
  const complete = avatar === saved || (presence !== null && avatar === presence.avatar && decoration === presence.decoration)

  useEffect(() => {
    if (complete) discordReady()
  }, [complete])

  return (
    <div data-intro-picture className="relative size-14 shrink-0 rounded-full bg-card">
      {avatar && <img src={avatar} alt="" width={56} height={56} className="size-14 rounded-full object-cover" />}
      <noscript>
        <img src={saved} alt="" width={56} height={56} className="size-14 rounded-full object-cover" />
      </noscript>
      {decoration && <img src={decoration} alt="" className="late pointer-events-none absolute top-1/2 left-1/2 size-[67.2px] max-w-none -translate-1/2" />}
      {presence && (
        <Tip label={names[presence.status]} className="late absolute right-[-7px] bottom-[-7px] size-8 cursor-default rounded-full">
          <Badge status={presence.status} />
        </Tip>
      )}
    </div>
  )
}

/** Discord's shapes on its own grid. The gap around them and the holes in them are the page showing through. */
function Badge({ status }: { status: Status }) {
  const color = colors[status]
  const page = 'var(--color-background)'
  return (
    <svg aria-hidden viewBox="0 0 32 32" className="size-8 overflow-visible">
      {status === 'mobile' ? (
        <>
          <rect x="4" y="-4" width="24" height="32" rx="6" fill={page} />
          <rect x="8" y="0" width="16" height="24" rx="3" fill={color} />
          <rect x="10" y="4" width="12" height="14" fill={page} />
          <ellipse cx="16" cy="20.7" rx="2" ry="2" fill={page} />
        </>
      ) : (
        <>
          <circle cx="16" cy="16" r="12" fill={page} />
          <circle cx="16" cy="16" r="8" fill={color} />
          {status === 'idle' && <circle cx="12" cy="12" r="6" fill={page} />}
          {status === 'dnd' && <rect x="10" y="14" width="12" height="4" rx="2" fill={page} />}
          {status === 'offline' && <circle cx="16" cy="16" r="4" fill={page} />}
          {status === 'streaming' && <path d="M14 12.4v7.2l6-3.6z" fill={page} />}
        </>
      )}
    </svg>
  )
}

/** The address once its picture can be shown, so nothing flashes empty. A moving one starts as its first frame, which is a fraction of the size. */
function useLoaded(src: string | null | undefined) {
  const [ready, setReady] = useState<{ src: string; shown: string } | null>(null)
  useEffect(() => {
    if (!src) return
    let gone = false
    const show = async (address: string) => {
      const image = new Image()
      image.src = address
      await image.decode()
      if (!gone) setReady({ src, shown: address })
    }
    const still = show(src.replace(/&(animated|passthrough)=true/, '&$1=false'))
    // still pictures for visitors who asked for less motion
    const moving = matchMedia('(prefers-reduced-motion: reduce)').matches ? still : still.then(() => show(src))
    moving.catch(() => {}) // whatever was there before stays
    return () => {
      gone = true
    }
  }, [src])
  return ready && ready.src === src ? ready.shown : null
}

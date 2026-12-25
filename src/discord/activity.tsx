import { RocketIcon } from '@radix-ui/react-icons'
import { useEffect, useState } from 'react'
import { Tip } from '../tips/tip'
import type { Activity, Presence } from './presence'

/** What Discord shows under the name: the activity if there is one, otherwise the custom status. */
export function ActivityLine({ presence }: { presence: Presence | null }) {
  if (presence?.activity) return <Doing {...presence.activity} />
  if (!presence?.custom) return null
  const { text, emoji, emojiImage } = presence.custom
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-sm leading-5">
      {emojiImage ? <img src={emojiImage} alt="" className="size-5 shrink-0" /> : emoji && <span>{emoji}</span>}
      <span className="truncate">{text}</span>
    </p>
  )
}

function Doing({ verb, name, lines, image, badge, start, end }: Activity) {
  const now = useSeconds(start !== null)
  const [broken, setBroken] = useState<string[]>([])
  const works = (src: string | null): src is string => src !== null && !broken.includes(src)
  const song = verb === 'Listening to' && start !== null && end !== null && end > start
  const detail = lines.join(', ')
  return (
    <Tip
      label={[`${verb} ${name}`, ...lines].join(', ')}
      className="cursor-default rounded-(--corner-control) text-left flex min-w-0 items-center gap-2.5 text-sm leading-5"
    >
      <span className="relative size-11 shrink-0">
        {works(image) ? (
          <img src={image} alt="" onError={() => setBroken((all) => [...all, image])} className="size-11 rounded-(--corner-control) object-cover" />
        ) : (
          <span className="flex size-11 items-center justify-center rounded-(--corner-control) bg-card">
            <RocketIcon aria-hidden className="size-5 text-muted-foreground" />
          </span>
        )}
        {works(badge) && works(image) && (
          <img
            src={badge}
            alt=""
            onError={() => setBroken((all) => [...all, badge])}
            className="absolute -right-1 -bottom-1 size-4.5 rounded-full bg-background object-cover ring-2 ring-background"
          />
        )}
      </span>
      <span className="block min-w-0">
        <span className="block truncate font-medium">
          <span className="font-normal text-muted-foreground">{verb}</span> {name}
        </span>
        {(detail || (now !== null && start !== null && !song)) && (
          <span className="flex gap-2 text-muted-foreground">
            {detail && <span className="truncate">{detail}</span>}
            {now !== null && start !== null && !song && <span className="shrink-0 text-[#43a25a] tabular-nums">{clock(now - start)}</span>}
          </span>
        )}
        {song && now !== null && (
          <span className="mt-1 block h-0.5 overflow-hidden rounded-full bg-active">
            <span className="block h-full bg-foreground" style={{ width: `${Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100))}%` }} />
          </span>
        )}
      </span>
    </Tip>
  )
}

export function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const [hours, minutes, seconds] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, String(total % 60).padStart(2, '0')]
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}

/** The time, once a second. */
function useSeconds(on: boolean) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    if (!on) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [on])
  return on ? now : null
}

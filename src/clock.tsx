import { MoonIcon, SunIcon } from '@radix-ui/react-icons'
import { useEffect, useState } from 'react'
import type { Status } from './discord/presence'
import { Tip } from './tips/tip'

/** The time somewhere and what that means. Discord knows better than the hour does. */
export function local(now: Date, zone: string, status: Status | undefined) {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)
  const hour = Number(time.slice(0, 2))
  const up = status !== undefined && status !== 'offline'
  return { time, night: hour < 6 || hour >= 21, guess: up ? "and I'm up" : hour >= 3 && hour < 11 ? 'probably asleep' : 'probably awake' }
}

export function Clock({ place, status }: { place: { name: string; zone: string }; status: Status | undefined }) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      setNow(new Date())
      // again when the minute turns
      timer = setTimeout(tick, 60_020 - (Date.now() % 60_000))
    }
    tick()
    return () => clearTimeout(timer)
  }, [])
  if (!now) return null
  const { time, night, guess } = local(now, place.zone, status)
  const Icon = night ? MoonIcon : SunIcon
  return (
    <Tip
      label={`${time} in ${place.name}, ${guess}`}
      className="relative -my-1.5 flex h-8 shrink-0 cursor-default items-center gap-1 rounded-(--corner-control) text-muted-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:inset-x-0"
    >
      <Icon aria-hidden className="size-3.5" />
      <span className="text-sm leading-5 tabular-nums">{time}</span>
    </Tip>
  )
}

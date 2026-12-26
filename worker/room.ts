// enough for a good day, and a limit for a bad one
export const MOST = 500
export const PER_LINE = 12
// phones of one carrier and servers rented together share an area, so it holds a few lines and never the whole room
export const PER_AREA = 60

/** The line an address belongs to, and the area around it. Somebody with IPv6 has a whole /64 of addresses, and that is one line. */
export function networks(address: string): [line: string, area: string] {
  if (!address.includes(':')) return [address, `${address.split('.').slice(0, 3).join('.')}.*`]
  const [head = [], tail = []] = address.split('::').map((half) => half.split(':').filter(Boolean))
  const groups = [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].map((group) => Number.parseInt(group, 16).toString(16))
  return [`${groups.slice(0, 4).join(':')}::/64`, `${groups.slice(0, 3).join(':')}::/48`]
}

/** How many messages a page has left, and since when. */
export type Pace = { at: number; left: number }
// pages speak once a second, and a slow network hands over a few at once
const BURST = 6
const PER_SECOND = 1.5

/** What is left after one more message, or null when that was too much. */
export function calm(pace: Pace | undefined, now: number): Pace | null {
  const left = pace ? Math.min(BURST, pace.left + ((now - pace.at) / 1000) * PER_SECOND) : BURST
  return left < 1 ? null : { at: now, left: left - 1 }
}

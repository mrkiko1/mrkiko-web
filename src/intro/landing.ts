import { spring } from '../spring'
import { bend, place } from './wheel'

/** How long the intro takes to turn into the page. */
export const LANDING_MS = 1300

const FRAMES = 78

const between = (from: number, to: number, share: number) => from + (to - from) * share

/** Baked into keyframes, so it stays smooth while the page is busy. */
function play(element: Element, at: (seconds: number) => string) {
  const frames = Array.from({ length: FRAMES + 1 }, (_, frame) => ({ transform: at(((frame / FRAMES) * LANDING_MS) / 1000) }))
  return element.animate(frames, { duration: LANDING_MS, fill: 'both' })
}

/** Unrolls the wheel into the real row of logos, and flies the picture to its place in the header. */
export function land(overlay: HTMLElement) {
  const wheel = overlay.querySelector('.intro-wheel')
  const spokes = [...overlay.querySelectorAll('.intro-spoke')]
  const copy = overlay.querySelector('.intro-picture')
  const picture = document.querySelector('[data-intro-picture]')
  const logos = [...document.querySelectorAll('[data-intro-logos] img')]
  if (!wheel || !copy || !picture || !logos.length || logos.length !== spokes.length) return []

  // from here on it scrolls with the page, so nothing misses its place
  overlay.style.position = 'absolute'
  overlay.style.top = `${scrollY}px`
  overlay.style.height = `${innerHeight}px`

  const { left, top } = wheel.getBoundingClientRect()
  const centre = (element: Element) => {
    const box = element.getBoundingClientRect()
    return { x: box.left + box.width / 2 - left, y: box.top + box.height / 2 - top, width: box.width }
  }
  const homes = logos.map(centre)
  const first = homes[0] ?? { x: 0, y: 0 }
  const last = homes.at(-1) ?? first
  const middle = (first.x + last.x) / 2
  const rows = Math.abs(first.y - last.y) > 8 ? 2 : 1
  const start = centre(spokes[0] ?? wheel)
  const radius = Math.hypot(start.x, start.y)
  // a whole turn by now, or less when somebody skips early
  const degrees = (element: Element | null) => (element && Number.parseFloat(getComputedStyle(element).rotate)) || 0
  const spun = ((((degrees(wheel) + degrees(overlay.querySelector('.intro-turn')) + 180) % 360) + 360) % 360) - 180

  // a short breath in, then the wire opens from its middle and its ends whip after it
  const breath = (seconds: number) => 1 - 0.1 * Math.sin(Math.PI * Math.min(1, seconds / 0.24))
  const open = spring(0.62, 0.26)
  const lift = spring(0.56, 0.14)

  // two rows are the wheel's halves: their ends stay this far from the line between them, and only their middles flatten
  const ends = Math.PI / 2 - Math.PI / homes.length
  const apart = (last.y - first.y) / 2

  const flights = spokes.map((spoke, index) => {
    const home = homes[index] ?? first
    const lower = rows === 2 && index >= homes.length / 2
    const turned = place(index, homes.length, rows).turn + spun
    // along the wire from its middle: the top of the wheel, or its bottom for the second row
    const along = (((lower ? 180 - turned : turned) * Math.PI) / 180) * radius
    const lag = 0.12 + (Math.abs(along) / (Math.PI * radius)) * 0.07
    return play(spoke, (seconds) => {
      const flat = open(seconds - lag)
      const up = lift(seconds - 0.12)
      const curvature = (1 - flat) / radius
      const [x, y] = bend(between(along, home.x - middle, flat), curvature)
      const size = breath(seconds)
      const across = between(0, middle, up) + x * size
      if (rows === 1) return `translate(${across}px, ${between(-radius * size, home.y, up) + y * size}px)`
      const hang = bend(ends * radius, curvature)[1] - y + between(Math.cos(ends) * radius, apart, flat)
      return `translate(${across}px, ${between(0, first.y + apart, up) + (lower ? hang : -hang) * size}px)`
    })
  })

  const home = centre(picture)
  const across = spring(0.66, 0.1)
  const upward = spring(0.52, 0.1)
  const size = copy.clientWidth || 1
  flights.push(
    play(copy, (seconds) => {
      const x = across(seconds - 0.1)
      const scale = between(breath(seconds), home.width / size, x)
      return `translate(${home.x * x}px, ${home.y * upward(seconds - 0.1)}px) scale(${scale})`
    }),
  )
  return flights
}

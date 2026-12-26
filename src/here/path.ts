import { follower } from '../spring'

/**
 * Plays somebody's pointer back a moment late. Their points come in bundles, unevenly, and between two of them there is always a
 * next one to head for, so it runs along the path they really took instead of jumping or guessing.
 */
type Point = { t: number; x: number; y: number }

// what the network is allowed to be late by
export const SLACK = 300

export function createPath() {
  let points: Point[] = []
  let end = 0
  const last = () => points.at(-1)

  return {
    /** Points that were `step` ms apart and arrived together. */
    add(path: { x: number; y: number }[], now: number, step: number) {
      if (!path.length) return
      const every = step * path.length
      const due = end + every
      const flowing = points.length > 0 && now - end < every * 2.5
      // while they keep coming it holds an even beat and only leans towards when they really arrive
      end = flowing ? Math.min(now + SLACK, Math.max(now - SLACK, due + (now - due) * 0.15)) : now
      const from = last()
      const first = end - (path.length - 1) * step
      // it rested until now, so it doesn't creep over from its last place
      if (from && !flowing) points = [{ ...from, t: Math.min(first - step, now) }]
      path.forEach(({ x, y }, i) => {
        const t = Math.max(first + i * step, (last()?.t ?? Number.NEGATIVE_INFINITY) + 1)
        points.push({ t, x, y })
      })
    },
    /** Moves everything it knows, because the page has changed its shape. */
    put(x: number, y: number) {
      points = [{ t: 0, x, y }]
    },
    /** Where it is, `every` being how long one bundle lasts. `still` once there is nothing left to play. */
    at(now: number, every: number): { x: number; y: number; still: boolean } {
      const time = now - every - SLACK
      while (points.length > 3 && (points[2]?.t ?? 0) <= time) points.shift()
      let i = 0
      while (i + 1 < points.length && (points[i + 1]?.t ?? 0) <= time) i++
      const [a, b] = [points[i], points[i + 1]]
      if (!a) return { x: 0, y: 0, still: true }
      if (!b || time <= a.t) return { x: a.x, y: a.y, still: !b }
      // a curve through the points, with the direction at each taken from its neighbours
      const [before, after] = [points[i - 1] ?? a, points[i + 2] ?? b]
      const span = b.t - a.t
      const s = (time - a.t) / span
      const slope = (from: Point, to: Point, axis: 'x' | 'y') => (to.t > from.t ? ((to[axis] - from[axis]) / (to.t - from.t)) * span : 0)
      const curve = (axis: 'x' | 'y') => {
        const [p, q, m, n] = [a[axis], b[axis], slope(before, b, axis), slope(a, after, axis)]
        return (2 * s ** 3 - 3 * s ** 2 + 1) * p + (s ** 3 - 2 * s ** 2 + s) * m + (-2 * s ** 3 + 3 * s ** 2) * q + (s ** 3 - s ** 2) * n
      }
      return { x: curve('x'), y: curve('y'), still: false }
    },
  }
}

// how stiffly it is followed at full speed and at a stop, per second. Half as stiff at the stop, what is left to go shrinks evenly.
const [RUN, GLIDE] = [10, 5]
// from which speed on it counts as running
const FAST = 260

/**
 * Follows a path softly. In motion it stays close, and when the path stops it glides on the way it was going, slower and slower, and
 * comes to rest exactly where the path did. `unit` is how many pixels one step of the path's numbers is.
 */
export function createGlide(unit = 1) {
  const [x, y] = [follower(RUN), follower(RUN)]
  let was: { x: number; y: number } | undefined
  return {
    jump(to: { x: number; y: number }) {
      x.jump(to.x)
      y.jump(to.y)
      was = to
    },
    /** Moves on by some seconds and says where it is, and whether it has arrived. */
    step(to: { x: number; y: number }, seconds: number) {
      const speed = was && seconds ? (Math.hypot(to.x - was.x, to.y - was.y) * unit) / seconds : 0
      was = to
      const pull = GLIDE + (RUN - GLIDE) * Math.min(1, speed / FAST)
      x.step(to.x, seconds, pull)
      y.step(to.y, seconds, pull)
      return { x: x.at, y: y.at, there: Math.hypot(to.x - x.at, to.y - y.at) * unit < 0.1 }
    },
  }
}

// a mouse can report a thousand times a second, one place in this many ms is plenty
const GRAIN_MS = 12

/** Notes where this page's own pointer goes, and hands it out in even steps. */
export function createTrail() {
  let seen: Point[] = []
  const between = (from: number, to: number, share: number) => from + (to - from) * share
  return {
    add(now: number, x: number, y: number) {
      const [rested] = seen
      // it stood still until now, and didn't creep
      if (rested && seen.length === 1) rested.t = Math.max(rested.t, now - 16)
      const newest = seen.at(-1)
      // the newest place always counts, and the one before it only gives way within the same grain of time
      if (newest && seen.length > 1 && Math.floor(newest.t / GRAIN_MS) === Math.floor(now / GRAIN_MS)) seen.pop()
      seen.push({ t: now, x, y })
    },
    /** The last `every` ms as `count` places, the newest last. What comes next starts from there. */
    take(now: number, every: number, count: number): { x: number; y: number }[] {
      const newest = seen.at(-1)
      if (!newest) return []
      let i = 0
      const path = Array.from({ length: count }, (_, k) => {
        const t = now - (every / count) * (count - 1 - k)
        while (i + 1 < seen.length && (seen[i + 1]?.t ?? 0) <= t) i++
        const [a, b] = [seen[i] ?? newest, seen[i + 1]]
        const share = b && t > a.t ? (t - a.t) / (b.t - a.t) : 0
        return { x: between(a.x, b?.x ?? a.x, share), y: between(a.y, b?.y ?? a.y, share) }
      })
      seen = [newest]
      return path
    },
  }
}

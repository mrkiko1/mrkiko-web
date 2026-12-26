import { PARTS, type Place } from './wire'

/** A part of the page. Text runs from its left edge at the same size everywhere, everything else stretches with its width. */
export type Box = { left: number; top: number; width: number; height: number; text: boolean }

// Everything somebody can point at, from the smallest things to whole cards. Only what is there for everyone, in every width: the
// parts are counted, so the list has to be the same on every screen.
const PARTS_OF_THE_PAGE = [
  'header',
  '[data-intro-picture]',
  'h1',
  '[data-intro-contacts] > li',
  '[data-intro-logos] button',
  'h2',
  'article',
  'article .sleeve',
  'article h3',
  'article :is(button, a)[data-tip]',
  'article [data-slot="slider"]',
  'article [data-slot="card-description"]',
  'article :is(dt, dd)',
  'article .preview',
  'footer',
].join()

// beside a part, one whole step is this many pixels
const STEP = 256

/** Along one side: inside a part a share of it, beside it pixels, because a gap doesn't grow with what is next to it. */
const share = (at: number, start: number, long: number, text: boolean) => {
  const inside = at - start
  if (inside < 0) return inside / STEP
  if (text) return inside / STEP
  return inside > long ? 1 + (inside - long) / STEP : inside / long
}
const back = (part: number, start: number, long: number, text: boolean) => {
  if (part < 0 || text) return start + part * STEP
  return part > 1 ? start + long + (part - 1) * STEP : start + part * long
}

/** Finds what a point is on, or the nearest thing to it. Of two things that lie on each other it is the smaller one. */
export function placeOf(boxes: (Box | null)[], x: number, y: number): Place {
  let best: { part: number; box: Box } | undefined
  let least = Number.POSITIVE_INFINITY
  for (const [part, box] of boxes.entries()) {
    if (!box) continue
    const away = Math.hypot(Math.max(box.left - x, 0, x - box.left - box.width), Math.max(box.top - y, 0, y - box.top - box.height))
    // a whole card only counts far away from everything on it
    const cost = away * 1000 + Math.sqrt(box.width * box.height) + (box.width * box.height > 90_000 ? 40_000 : 0)
    if (cost < least) [best, least] = [{ part, box }, cost]
  }
  if (!best) return { part: 0, x: 0, y: 0 }
  const { left, top, width, height, text } = best.box
  return { part: best.part, x: share(x, left, width, text), y: share(y, top, height, false) }
}

export function pointOf(boxes: (Box | null)[], { part, x, y }: Place) {
  let at = Math.min(part, boxes.length - 1)
  // something this screen has no room for: next to whatever comes before it
  while (at > 0 && !boxes[at]) at--
  const box = boxes[at]
  if (!box) return { x: 0, y: 0 }
  return { x: back(x, box.left, box.width, box.text), y: back(y, box.top, box.height, false) }
}

/** The page's parts in order, null for those that don't show. Measured without the pop-in, which moves nothing for real. */
export function measure(): (Box | null)[] {
  return [...document.querySelectorAll<HTMLElement>(PARTS_OF_THE_PAGE)]
    .filter((element) => !element.closest('[aria-hidden="true"]'))
    .slice(0, PARTS)
    .map((element) => {
      if (!element.offsetWidth || !element.offsetHeight) return null
      let [left, top] = [0, 0]
      for (let one: HTMLElement | null = element; one; one = one.offsetParent as HTMLElement | null) {
        left += one.offsetLeft
        top += one.offsetTop
      }
      const text = /^(H\d|P|DT|DD)$/.test(element.tagName)
      return { left, top, width: element.offsetWidth, height: element.offsetHeight, text }
    })
}

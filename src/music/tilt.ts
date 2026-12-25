import { type RefObject, useEffect } from 'react'
import { follower } from '../spring'

// how stiffly the print follows the mouse, per second, and how quickly its light comes and goes
const PULL = 16
const FADE = 11

/**
 * Lets an element lean with the mouse like a poster on Apple TV. It hands three numbers to its styles: --x and --y, where the mouse
 * is from -1 to 1, and --lit, from 0 to 1. All of them move on springs, so nothing jumps when the mouse comes, turns or leaves.
 */
export function useTilt(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current
    if (!element || !matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return
    const [x, y, lit] = [follower(PULL), follower(PULL), follower(FADE)]
    const to = { x: 0, y: 0, lit: 0 }
    let frame = 0
    let last = 0

    const step = (now: number) => {
      const seconds = Math.min(now - last, 50) / 1000
      last = now
      x.step(to.x, seconds)
      y.step(to.y, seconds)
      lit.step(to.lit, seconds)
      const settled = Math.abs(to.x - x.at) + Math.abs(to.y - y.at) + Math.abs(to.lit - lit.at) < 0.002
      if (settled && !to.lit) element.removeAttribute('style')
      else element.style.cssText = `--x: ${x.at.toFixed(4)}; --y: ${y.at.toFixed(4)}; --lit: ${lit.at.toFixed(4)}`
      frame = settled ? 0 : requestAnimationFrame(step)
    }
    const wake = () => {
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    }

    const listening = new AbortController()
    const { signal } = listening
    element.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse') return
        const box = element.getBoundingClientRect()
        to.x = ((event.clientX - box.left) / box.width) * 2 - 1
        to.y = ((event.clientY - box.top) / box.height) * 2 - 1
        to.lit = 1
        wake()
      },
      { signal, passive: true },
    )
    element.addEventListener(
      'pointerleave',
      () => {
        to.x = to.y = to.lit = 0
        wake()
      },
      { signal },
    )
    return () => {
      listening.abort()
      cancelAnimationFrame(frame)
    }
  }, [ref])
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import './tips.css'
import { follower } from '../spring'
import { hide, type Shown, useShown } from './store'

// from the mouse to the words, and from the words to the edge of the window
const GAP = 18
const MARGIN = 8
// how stiffly it follows, per second
const PULL = 34
// how long the words take to melt away before the next ones come up
const MELT_MS = 90
// a tapped one goes away by itself
const TAP_MS = 1800

/** The page's one tooltip. It glides along on the right of the mouse, and its words melt into the next ones. */
export function TipLayer() {
  const shown = useShown()
  const bubble = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const mouse = useRef({ x: 0, y: 0 })
  const latest = useRef<Shown | null>(null)
  const [label, setLabel] = useState('')
  const [melted, setMelted] = useState(false)
  const melting = useRef<ReturnType<typeof setTimeout>>(undefined)
  const next = shown?.label

  useLayoutEffect(() => {
    latest.current = shown
  })

  // The first words are there at once. Later ones wait until the old ones have melted, and on a quick sweep only the latest come up.
  useEffect(() => {
    if (!next) {
      const timer = setTimeout(() => setLabel(''), MELT_MS)
      return () => clearTimeout(timer)
    }
    if (!label) return setLabel(next)
    if (next === label || melting.current) return
    setMelted(true)
    melting.current = setTimeout(() => {
      melting.current = undefined
      setLabel(latest.current?.label ?? next)
      setMelted(false)
    }, MELT_MS)
  }, [next, label])

  useEffect(() => () => clearTimeout(melting.current), [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: new words have a new width
  useLayoutEffect(() => {
    if (bubble.current && words.current) bubble.current.style.width = `${words.current.offsetWidth + 2}px`
  }, [label])

  useEffect(() => {
    const track = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      mouse.current = { x: event.clientX, y: event.clientY }
      // a button that is switched off, or a page the browser froze and brought back, never says that the mouse has left
      const explained = event.target instanceof Element && event.target.closest('[data-tip]')
      if (latest.current && !latest.current.beside && !explained) hide(latest.current.owner)
    }
    window.addEventListener('pointermove', track, { passive: true })
    return () => window.removeEventListener('pointermove', track)
  }, [])

  const visible = shown !== null
  useEffect(() => {
    const element = bubble.current
    if (!visible || !element) return
    const [x, y] = [follower(PULL), follower(PULL)]
    let last = 0
    let frame = 0

    const target = () => {
      const { offsetWidth: width, offsetHeight: height } = element
      const beside = latest.current?.beside
      const box = beside?.element.getBoundingClientRect()
      let [left, top] = [mouse.current.x + GAP, mouse.current.y - height / 2]
      if (box) [left, top] = beside?.touch ? [box.left + (box.width - width) / 2, box.top - height - 6] : [box.right + 8, box.top + (box.height - height) / 2]
      // without room on the right it moves down as well, so it never covers what the mouse is on
      const over = Math.max(0, left + width + MARGIN - document.documentElement.clientWidth)
      return { x: Math.max(MARGIN, left - over), y: Math.max(MARGIN, top + (beside?.touch ? 0 : Math.min(over, height + 6))) }
    }
    const draw = () => {
      element.style.transform = `translate3d(${x.at}px, ${y.at}px, 0)`
    }
    const step = (now: number) => {
      const to = target()
      const seconds = last ? Math.min(now - last, 50) / 1000 : 0
      last = now
      x.step(to.x, seconds)
      y.step(to.y, seconds)
      draw()
      frame = requestAnimationFrame(step)
    }
    // it comes up where the mouse is, not where it last was
    const start = target()
    x.jump(start.x)
    y.jump(start.y)
    draw()
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [visible])

  const { owner, beside } = shown ?? {}
  useEffect(() => {
    if (!owner) return
    const close = (event: KeyboardEvent) => event.key === 'Escape' && hide(owner)
    window.addEventListener('keydown', close)
    const timer = beside?.touch ? setTimeout(() => hide(owner), TAP_MS) : undefined
    return () => {
      window.removeEventListener('keydown', close)
      clearTimeout(timer)
    }
  }, [owner, beside])

  return (
    // what it says is the button's own name already, so screen readers skip it
    <div ref={bubble} aria-hidden className="tip" data-shown={visible || undefined}>
      <div className="tip-bubble">
        <span ref={words} className="tip-words" data-melted={melted || undefined}>
          {label}
        </span>
      </div>
    </div>
  )
}

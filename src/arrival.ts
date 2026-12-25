import { type RefObject, useEffect } from 'react'

/** Lets a section's title and cards pop in, each once it is well inside the screen. Whatever is on screen from the start is just there. */
export function useArrival(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const section = ref.current
    if (!section || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // the intro holds the page one screen lower than it will be
    const lowered = document.documentElement.dataset.intro === 'load' ? innerHeight : 0
    const waiting = [...section.querySelectorAll<HTMLElement>('h2, article')].filter((one) => one.getBoundingClientRect().top - lowered > innerHeight * 0.9)

    const observer = new IntersectionObserver(
      (entries) => {
        // those that turn up together, like two cards side by side, go one after the other
        let order = 0
        for (const { target, isIntersecting, boundingClientRect } of entries) {
          const passed = boundingClientRect.bottom < 0
          if (!(target instanceof HTMLElement) || !(isIntersecting || passed)) continue
          observer.unobserve(target)
          target.style.setProperty('--order', `${order++}`)
          target.dataset.arrival = 'now'
        }
      },
      { rootMargin: '0px 0px -14% 0px' },
    )
    for (const one of waiting) {
      one.dataset.arrival = 'waiting'
      observer.observe(one)
    }
    return () => {
      observer.disconnect()
      for (const one of waiting) delete one.dataset.arrival
    }
  }, [ref])
}

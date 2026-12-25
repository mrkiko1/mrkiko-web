import { type RefObject, useEffect, useState } from 'react'

/** True while an element is on screen or about to be. What depends on it is loaded on the way there and dropped again far away. */
export function useNear(ref: RefObject<Element | null>) {
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    // a screen ahead in both directions, so nobody sees it arrive
    const observer = new IntersectionObserver(([entry]) => setNear(Boolean(entry?.isIntersecting)), { rootMargin: '100% 0px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return near
}

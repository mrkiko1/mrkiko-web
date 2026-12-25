import { type ReactNode, useRef } from 'react'
import { useArrival } from './arrival'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useArrival(ref)
  return (
    <section ref={ref} className="mt-12">
      <h2 className="mb-3 text-2xl leading-8 font-semibold tracking-tight">{title}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </section>
  )
}

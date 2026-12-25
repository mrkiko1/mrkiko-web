import { useSyncExternalStore } from 'react'

/** Who is explained right now, with which words, and where: at the mouse, or beside an element for keyboards and fingers. */
export type Shown = { owner: string; label: string; beside?: { element: Element; touch: boolean } }

// long enough to get from one logo to the next without the tooltip leaving
const GRACE_MS = 90

let shown: Shown | null = null
let leaving: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function set(next: Shown | null) {
  clearTimeout(leaving)
  leaving = undefined
  shown = next
  for (const listen of listeners) listen()
}

export const show = (next: Shown) => set(next)

export function hide(owner: string) {
  if (shown?.owner !== owner || leaving) return
  leaving = setTimeout(() => set(null), GRACE_MS)
}

/** New words for whoever is explained right now, like play turning into pause under the mouse. */
export function rename(owner: string, label: string) {
  if (shown?.owner === owner && shown.label !== label) set({ ...shown, label })
}

export const useShown = () =>
  useSyncExternalStore(
    (listen) => {
      listeners.add(listen)
      return () => listeners.delete(listen)
    },
    () => shown,
    () => null,
  )

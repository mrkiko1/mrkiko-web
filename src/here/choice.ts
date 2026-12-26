import { useSyncExternalStore } from 'react'

/** Whether somebody wants to share their cursor and see the others'. Null until they have said so. */
export type Choice = 'yes' | 'no' | null

const KEY = 'cursors'
const listeners = new Set<() => void>()
// what they said on this visit, for browsers that refuse to remember anything
let said: Choice = null

export function chosen(): Choice {
  try {
    const kept = localStorage.getItem(KEY)
    if (kept === 'yes' || kept === 'no') return kept
  } catch {}
  return said
}

export function choose(choice: 'yes' | 'no') {
  said = choice
  try {
    localStorage.setItem(KEY, choice)
  } catch {}
  for (const listen of listeners) listen()
}

/** Undefined while the page is still being built and nobody can have chosen. */
export const useChoice = (): Choice | undefined =>
  useSyncExternalStore(
    (listen) => {
      listeners.add(listen)
      // an answer in one tab counts in all of them
      window.addEventListener('storage', listen)
      return () => {
        listeners.delete(listen)
        window.removeEventListener('storage', listen)
      }
    },
    chosen,
    () => undefined,
  )

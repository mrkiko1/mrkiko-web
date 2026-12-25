import type { Status } from './presence'

export type { Status }

/** Discord's own. */
export const colors: Record<Status, string> = {
  online: '#43a25a',
  mobile: '#43a25a',
  idle: '#ca9654',
  dnd: '#d83a42',
  offline: '#82838b',
  streaming: '#9147ff',
}

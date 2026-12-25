import { existsSync } from 'node:fs'

const own = new URL('../me/', import.meta.url)

/** Where the page's content is: your own in me/, or the example until you have one. */
export const folder = existsSync(new URL('content.ts', own)) ? own : new URL('../example/', import.meta.url)

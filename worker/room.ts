// enough for a good day, and a limit for a bad one
export const MOST = 500
export const PER_ADDRESS = 12
// pages send twenty places a second
export const PER_SECOND = 40

/** Reads a place a page sent: whole pixels from the middle of the column and from the top. Anything else is null. */
export function place(message: unknown): [number, number] | null {
  if (typeof message !== 'string' || message.length > 24) return null
  const [, x, y] = message.match(/^(-?\d{1,4}),(\d{1,5})$/) ?? []
  return x === undefined || y === undefined ? null : [Number(x), Number(y)]
}

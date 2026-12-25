/** Which bytes a range header asks for, both ends included. Null means the whole file is a fine answer. */
export function piece(range: string, size: number): { from: number; to: number } | 'outside' | null {
  const [, first, last] = range.match(/^bytes=(\d{0,12})-(\d{0,12})$/) ?? []
  if (first === undefined || last === undefined || (!first && !last)) return null
  // "-500" is the last 500 bytes
  const from = first ? Number(first) : Math.max(0, size - Number(last))
  const to = first && last ? Math.min(Number(last), size - 1) : size - 1
  if (first && last && Number(last) < Number(first)) return null
  return from >= size || (!first && Number(last) === 0) ? 'outside' : { from, to }
}

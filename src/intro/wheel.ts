// The intro's spinner is the row of logos rolled up. It is as long around as the row is wide, so it unrolls without stretching.

/**
 * Where a logo sits on the wheel: `turn` in degrees clockwise from the top, and its `order` going round.
 * One row is cut at the bottom, two rows are the wheel's upper and lower half.
 */
export function place(index: number, count: number, rows: 1 | 2) {
  const step = 360 / count
  if (rows === 1) return { turn: (index - (count - 1) / 2) * step, order: index }
  const half = count / 2
  const middle = (half - 1) / 2
  if (index < half) return { turn: (index - middle) * step, order: index }
  return { turn: 180 - (index - half - middle) * step, order: count - 1 - (index - half) }
}

/** A springy wire that starts at its middle and runs `along` to one side. No curvature is flat, a negative one bends the other way. */
export function bend(along: number, curvature: number): [x: number, y: number] {
  const turn = along * curvature
  if (Math.abs(turn) < 1e-4) return [along, (along * turn) / 2]
  return [Math.sin(turn) / curvature, (1 - Math.cos(turn)) / curvature]
}

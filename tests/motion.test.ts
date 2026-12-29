import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { rest, spring } from '../src/spring'

test("the smooth curve in the stylesheet is Apple's spring without a bounce", () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
  const points = css.match(/--ease-smooth: linear\(([^)]+)\)/)?.[1]?.split(', ') ?? []
  assert.ok(points.length > 20, `only ${points.length} points`)
  const [curve, end] = [spring(1, 0), rest(1, 0)]
  for (const point of points.slice(1, -1)) {
    const [value, at] = point.split(' ').map(Number.parseFloat)
    assert.ok(Math.abs((value ?? 0) - curve(((at ?? 0) / 100) * end)) < 0.003, point)
  }
})

test('a spring starts at rest, arrives, and only swings past with a bounce', () => {
  const peak = (bounce: number) => Math.max(...Array.from({ length: 400 }, (_, i) => spring(0.5, bounce)(i / 200)))
  assert.equal(spring(0.5, 0.3)(0), 0)
  assert.equal(spring(0.5, 0.3)(-1), 0)
  assert.ok(Math.abs(spring(0.5, 0.3)(3) - 1) < 1e-6)
  assert.ok(peak(0) <= 1)
  assert.ok(peak(0.3) > 1.03 && peak(0.3) < 1.06)
})

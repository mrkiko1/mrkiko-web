import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { bend, place } from '../src/intro/wheel'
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

test('the logos sit evenly round the wheel and light up in one lap', () => {
  for (const rows of [1, 2] as const) {
    const spokes = Array.from({ length: 16 }, (_, index) => place(index, 16, rows)).sort((a, b) => a.order - b.order)
    assert.deepEqual(
      spokes.map(({ order }) => order),
      Array.from({ length: 16 }, (_, order) => order),
    )
    spokes.slice(1).forEach(({ turn }, at) => {
      assert.ok(Math.abs(turn - (spokes[at]?.turn ?? 0) - 22.5) < 1e-9, `step ${at} with ${rows} rows`)
    })
  }
})

test('the wire is a full circle when closed and a straight line when open', () => {
  const radius = 840 / (2 * Math.PI)
  const [x, y] = bend(420, 1 / radius)
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y - 2 * radius) < 1e-9, 'its end is opposite its middle')
  assert.deepEqual(bend(420, 0), [420, 0])
  // no jump where the exact formula hands over to the flat one
  const [near, exact] = [bend(420, 0.99e-4 / 420), bend(420, 1.01e-4 / 420)]
  assert.ok(Math.abs(near[0] - exact[0]) < 1e-3 && Math.abs(near[1] - exact[1]) < 1e-3)
})

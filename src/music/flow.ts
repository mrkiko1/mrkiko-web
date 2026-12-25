/** The fluid behind the top of the page. */
export type Flow = { show(glow: string): void; play(playing: boolean, live: boolean): void; stop(): void }

// something this soft doesn't get smoother with more
const FRAMES = 24
// how long one song's colours take to turn into the next one's, in seconds
const BLEND = 1.6
// how strong it is: any more and the line under the name gets hard to read. A moving video brings most of the light itself.
const [REST, PLAYING, LIVE] = [0.26, 0.32, 0.1]

const vertex = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'

const fragment = `
precision highp float;
uniform vec2 size;
uniform float time, blend, strength;
uniform sampler2D before, now;

// the page's own colour, #161618
const vec3 page = vec3(22., 22., 24.) / 255.;

float grain(vec2 at) { return fract(52.9829189 * fract(dot(at, vec2(.06711056, .00583715)))); }

// a cover's colours round a point, softened, so its texture never shows
vec3 cover(sampler2D from, vec2 at) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 4; i++) {
    float turn = float(i) * 1.5708 + .6;
    sum += texture2D(from, at + .07 * vec2(cos(turn), sin(turn))).rgb;
  }
  return sum / 4.;
}

void main() {
  vec2 place = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  // on phones it is as tall as it is wide, on wide screens it only gets wider
  vec2 flow = vec2((place.x - size.x * .5) / 620., place.y / 520.) * 1.7;
  // every fold bends the next one, which is what makes it move like a fluid
  for (float i = 1.; i < 5.; i++) {
    flow.x += .62 / i * sin(i * 1.35 * flow.y + time * .31 + i * 1.7);
    flow.y += .52 / i * cos(i * 1.15 * flow.x + time * .23 + i * 2.3);
  }
  vec2 at = .5 + .4 * sin(flow * vec2(.9, 1.1));
  vec3 color = mix(cover(before, at), cover(now, at), blend);

  // its lower edge drifts with the fluid instead of ending on a line
  float down = place.y / size.y + .1 * sin(flow.x * 1.1) - .05 * cos(flow.y * 1.3);
  float left = 1. - smoothstep(0., .92, down);
  left *= left * (1. - smoothstep(.75, 1., place.y / size.y));
  float swell = .72 + .28 * sin(flow.x + flow.y * .8);

  vec3 light = color * left * swell * strength;
  vec3 lit = page + light * (1. - page);
  // a dark screen has too few shades for this, and rounding them would draw stripes, so every pixel is rounded a little differently
  float share = smoothstep(0., .012, max(light.r, max(light.g, light.b)));
  vec3 dither = vec3(grain(gl_FragCoord.xy), grain(gl_FragCoord.xy + 17.3), grain(gl_FragCoord.xy + 41.7)) - .5;
  gl_FragColor = vec4(lit + dither * share * 1.5 / 255., 1.);
}`

/** Draws into a canvas for as long as it can be seen. Without WebGL the page just stays grey, and under reduced motion it stands still. */
export function startFlow(canvas: HTMLCanvasElement): Flow | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  const program = gl?.createProgram()
  if (!gl || !program) return null
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('The light did not compile', gl.getProgramInfoLog(program))
    return null
  }
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram is no React hook
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  // one triangle that covers everything
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(program, 0, 'p')
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const [size, time, blend, strength] = ['size', 'time', 'blend', 'strength'].map(uniform)

  const textures = [gl.createTexture(), gl.createTexture()]
  for (const texture of textures) {
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3))
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  }
  gl.uniform1i(uniform('before') ?? null, 0)
  gl.uniform1i(uniform('now') ?? null, 1)

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  // starts somewhere it already looks good
  let clock = 40
  let blended = 1
  let speed = 1
  let bright = 0
  let playing = false
  let target = REST
  let seen = true
  let frame = 0
  let last = 0
  let wanted = ''

  const draw = () => {
    const [width, height] = [canvas.clientWidth, canvas.clientHeight]
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }
    gl.uniform2f(size ?? null, width, height)
    gl.uniform1f(time ?? null, clock)
    gl.uniform1f(blend ?? null, blended * blended * (3 - 2 * blended))
    gl.uniform1f(strength ?? null, bright)
    for (const [unit, texture] of textures.entries()) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const step = (now: number) => {
    frame = seen ? requestAnimationFrame(step) : 0
    const seconds = (now - last) / 1000
    if (seconds < 0.8 / FRAMES) return
    last = now
    const passed = Math.min(seconds, 0.1)
    const ease = 1 - Math.exp(-1.6 * passed)
    speed += ((playing ? 1.9 : 1) - speed) * ease
    bright += (target - bright) * ease
    clock += passed * speed
    blended = Math.min(1, blended + passed / BLEND)
    draw()
  }
  const wake = () => {
    if (still || frame || !seen) return
    last = performance.now()
    frame = requestAnimationFrame(step)
  }
  const observer = new IntersectionObserver(([entry]) => {
    seen = Boolean(entry?.isIntersecting)
    wake()
  })
  observer.observe(canvas)
  const resized = new ResizeObserver(() => still && draw())
  resized.observe(canvas)
  wake()

  return {
    show(glow) {
      wanted = glow
      const image = new Image()
      image.src = glow
      image.decode().then(
        () => {
          // somebody skipped on in the meantime
          if (wanted !== glow) return
          textures.reverse()
          gl.activeTexture(gl.TEXTURE1)
          gl.bindTexture(gl.TEXTURE_2D, textures[1] ?? null)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
          blended = still ? 1 : 0
          if (still) {
            bright = REST
            draw()
          }
        },
        () => {}, // the last song's colours stay
      )
    },
    play(now, live) {
      playing = now
      target = live ? LIVE : now ? PLAYING : REST
    },
    stop() {
      observer.disconnect()
      resized.disconnect()
      cancelAnimationFrame(frame)
      seen = false
    },
  }
}

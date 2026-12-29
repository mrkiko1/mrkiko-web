import type { Beat } from './beat'

/** The fluid behind the top of the page. */
export type Flow = { show(glow: string): void; play(playing: boolean, live: boolean): void; stop(): void }

// something this soft doesn't get smoother with more
const FRAMES = 24
// how long one song's colours take to turn into the next one's, in seconds
const BLEND = 1.6
// how strong it is: faint until the song moves it. A moving video brings light of its own.
const [REST, PLAYING, LIVE, HIT] = [0.24, 0.26, 0.12, 0.6]
// how fast each part of the sound comes up and dies away, per second: [bass, middle, top, pitch]
const RISE = [35, 9, 25, 3]
const FALL = [4.5, 2.5, 6, 2]
// the flow takes longer to gather speed from the bass and to lose it
const SURGE = 1.8
// this soft, half the pixels look the same and cost a quarter
const SCALE = 0.5

const vertex = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'

const fragment = `
precision highp float;
uniform vec2 size;
uniform float time, blend, strength;
// what the song sounds like: bass, middle, top and pitch
uniform vec4 sound;
uniform sampler2D before, now;

// the page's own colour, #0f0f11
const vec3 page = vec3(15., 15., 17.) / 255.;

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

// a curtain of light hanging across the page, thin above and trailing below, as an aurora does
float curtain(vec2 at, float level, float waves, float drift) {
  float line = level + .07 * sin(at.x * waves + drift) + .04 * sin(at.x * waves * 2.3 - drift * 1.4);
  float away = at.y - line;
  float glow = exp(-away * away / (away > 0. ? .012 : .0035));
  // rays that stand in it and wander
  // the top of the sound makes them shimmer
  float deep = .2 + .35 * sound.z;
  return glow * (1. - deep + deep * sin(at.x * 23. + sin(at.x * 7. + drift * 2.) * 2.));
}

void main() {
  vec2 place = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / ${SCALE.toFixed(2)};
  vec2 full = size / ${SCALE.toFixed(2)};
  vec2 unit = place / full;
  // on phones it is as tall as it is wide, on wide screens it only gets wider
  vec2 flow = vec2((place.x - full.x * .5) / 620., place.y / 520.) * 1.7;
  // every fold bends the next one, which is what makes it move like a fluid
  for (float i = 1.; i < 5.; i++) {
    flow.x += .62 / i * sin(i * 1.35 * flow.y + time * .31 + i * 1.7);
    flow.y += .52 / i * cos(i * 1.15 * flow.x + time * .23 + i * 2.3);
  }
  vec2 at = .5 + .4 * sin(flow * vec2(.9, 1.1));
  // a second place in the cover, far from the first, so two of its colours meet instead of averaging into one.
  // The higher the song sounds, the more the second one takes over.
  vec2 other = .5 + .4 * sin(flow.yx * vec2(1.2, .8) + 2.4);
  float share2 = smoothstep(.2, .8, .5 + .5 * sin(flow.x * .8 - flow.y * .6 + time * .11) + (sound.w - .5) * .6);
  vec3 first = mix(cover(before, at), cover(now, at), blend);
  vec3 second = mix(cover(before, other), cover(now, other), blend);
  // richer than the cover: thin light over a dark page turns grey otherwise
  first = clamp(mix(vec3(dot(first, vec3(.2126, .7152, .0722))), first, 1.7), 0., 1.);
  second = clamp(mix(vec3(dot(second, vec3(.2126, .7152, .0722))), second, 1.7), 0., 1.);

  // one long fade from the top to nothing at the foot of the screen, its edge drifting with the fluid
  float down = unit.y + .08 * sin(flow.x * 1.1) - .04 * cos(flow.y * 1.3);
  float left = 1. - smoothstep(0., .95, down);
  left *= left * (1. - smoothstep(.8, 1., unit.y));
  // folds of light and dark, not one even wash
  float swell = .45 + .55 * smoothstep(-1., 1., sin(flow.x * 1.3 + flow.y * .9));
  vec3 light = mix(first, second, share2) * left * swell * strength;

  // the bass blooms out of the top edge
  vec2 from = vec2((unit.x - .5) * full.x / full.y, unit.y + .08);
  light += first * exp(-dot(from, from) * (9. - 5. * sound.x)) * sound.x * .22;
  // two curtains rise and brighten with the middle, higher up the higher the song sounds
  vec2 sky = vec2(place.x / 900., unit.y);
  float fade = 1. - smoothstep(.25, .75, unit.y);
  light += second * curtain(sky, .26 - .1 * sound.w, 4.2, time * .5) * fade * (.14 + .55 * sound.y);
  light += first * curtain(sky + 1.7, .4 - .12 * sound.w, 3.1, -time * .37) * fade * (.09 + .42 * sound.y);

  // bright colours level off before the line under the name, grey on top of them, gets hard to read
  float bright = dot(light, vec3(.2126, .7152, .0722));
  float over = max(bright - .09, 0.);
  light *= (min(bright, .09) + over / (1. + over / .09)) / max(bright, .001);
  vec3 lit = page + light * (1. - page);
  // a dark screen has too few shades for this, and rounding them would draw stripes, so every pixel is rounded a little differently
  float share = smoothstep(0., .012, max(light.r, max(light.g, light.b)));
  vec3 dither = vec3(grain(gl_FragCoord.xy), grain(gl_FragCoord.xy + 17.3), grain(gl_FragCoord.xy + 41.7)) - .5;
  gl_FragColor = vec4(lit + dither * share * 1.5 / 255., 1.);
}`

/** Draws into a canvas for as long as it can be seen. Without WebGL the page just stays grey, and under reduced motion it stands still. */
export function startFlow(canvas: HTMLCanvasElement, beat: { current: Beat }): Flow | null {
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
  const [size, time, blend, strength, sound] = ['size', 'time', 'blend', 'strength', 'sound'].map(uniform)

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
  const heard = [0, 0, 0, 0]
  let surge = 0
  let playing = false
  let target = REST
  let seen = true
  let frame = 0
  let last = 0
  let wanted = ''

  const draw = () => {
    const [width, height] = [Math.round(canvas.clientWidth * SCALE), Math.round(canvas.clientHeight * SCALE)]
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }
    gl.uniform2f(size ?? null, width, height)
    gl.uniform1f(time ?? null, clock)
    gl.uniform1f(blend ?? null, blended * blended * (3 - 2 * blended))
    gl.uniform1f(strength ?? null, bright + (heard[0] ?? 0) * HIT)
    gl.uniform4f(sound ?? null, heard[0] ?? 0, heard[1] ?? 0, heard[2] ?? 0, heard[3] ?? 0)
    for (const [unit, texture] of textures.entries()) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const step = (now: number) => {
    frame = seen ? requestAnimationFrame(step) : 0
    const seconds = (now - last) / 1000
    // a hit is quick, and needs every frame to feel on time
    if (seconds < 0.8 / (playing ? 60 : FRAMES)) return
    last = now
    const passed = Math.min(seconds, 0.1)
    const ease = 1 - Math.exp(-1.6 * passed)
    speed += ((playing ? 1.9 : 1) - speed) * ease
    bright += (target - bright) * ease
    const next = (playing && beat.current?.()) || [0, 0, 0, 0]
    for (const [i, value] of next.entries()) {
      const was = heard[i] ?? 0
      heard[i] = was + (value - was) * (1 - Math.exp(-((value > was ? RISE[i] : FALL[i]) ?? 1) * passed))
    }
    surge += (next[0] - surge) * (1 - Math.exp(-SURGE * passed))
    // the video's light beats along (light.css)
    canvas.parentElement?.style.setProperty('--beat', (heard[0] ?? 0).toFixed(2))
    clock += passed * speed * (1 + 1.6 * surge)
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

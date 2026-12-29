// Turns a video into a project's preview in previews/ of me/ (or example/): a picture, and the short silent film it becomes on hover.
//   bun scripts/preview.ts <video> <name> [--width 800] [--poster 600] [--start 0.8] [--fade 0.4] [--quality 36]
// --width is the film's, --poster the picture's: 1.5 times the width it shows at on a desktop.
// The film starts at --start, which is also the picture, and what came before moves to its end, so it loops. --fade softens that seam.
// Needs ffmpeg with SVT-AV1 and x265, which is what Homebrew installs.
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { folder } from './folder'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    width: { type: 'string', default: '800' },
    poster: { type: 'string', default: '600' },
    start: { type: 'string', default: '0' },
    fade: { type: 'string', default: '0' },
    quality: { type: 'string', default: '36' },
  },
})
const [video, name] = positionals
const [width, poster, start, fade, quality] = [values.width, values.poster, values.start, values.fade, values.quality].map(Number) as [
  number,
  number,
  number,
  number,
  number,
]
if (!video || !name || !/^[a-z]+$/.test(name)) throw new Error('Give a video and a name in small letters')
if (![width, poster, start, fade, quality].every(Number.isFinite) || [width, poster].some((side) => side < 200 || side > 2000))
  throw new Error('--width and --poster take 200 to 2000, the others take numbers')

const run = (tool: string, args: string[]) => execFileSync(tool, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
const ask = (entry: string) => run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', entry, '-of', 'csv=p=0', video]).trim()
const length = Number(ask('format=duration'))
if (start >= length || (start > 0 && fade >= start)) throw new Error(`The video is ${length} seconds long, and --fade has to be shorter than --start`)

const out = (kind: string) => fileURLToPath(new URL(`previews/${name}.${kind}`, folder))
// ffmpeg writes BT.601 when nobody asks for more, and then leaves no note about it
const matrix = /^bt709/.test(ask('stream=color_space')) ? 'bt709' : 'bt601'
// tagged as the sRGB it was drawn in: Apple shows video tagged BT.709 darker, and the film would change colour as it fades in
const colour = 'setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv'
const even = `fps=60,scale=${width}:-2:flags=lanczos:in_color_matrix=${matrix},format=gbrp10le,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p10le,setsar=1,${colour}`
const seam = `${fade ? `[a][b]xfade=duration=${fade}:offset=${length - start - fade}` : '[a][b]concat=n=2'},format=yuv420p10le,${colour}`
const loop = start ? `[0:v]${even},split[x][y];[x]trim=${start},setpts=PTS-STARTPTS[a];[y]trim=0:${start},setpts=PTS-STARTPTS[b];${seam}[v]` : `[0:v]${even}[v]`

// 4:2:0 is all that phones and laptops decode in hardware
const film = [
  '-v',
  'error',
  '-y',
  '-i',
  video,
  '-filter_complex',
  loop,
  '-map',
  '[v]',
  '-an',
  '-pix_fmt',
  'yuv420p10le',
  '-map_metadata',
  '-1',
  '-movflags',
  '+faststart',
  '-g',
  '240',
]
run('ffmpeg', [...film, '-c:v', 'libsvtav1', '-preset', '3', '-crf', `${quality}`, '-svtav1-params', 'tune=0', out('av1.mp4')])
// for Safari on devices that can't play AV1, with a quality scale of its own
run('ffmpeg', [
  ...film,
  '-c:v',
  'libx265',
  '-preset',
  'slow',
  '-crf',
  `${Math.round(quality * 0.64 + 3)}`,
  '-tag:v',
  'hvc1',
  '-x265-params',
  'log-level=none',
  out('hevc.mp4'),
])
run('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-i',
  video,
  '-ss',
  `${start}`,
  '-frames:v',
  '1',
  '-vf',
  `${even},scale=${poster}:-2:flags=lanczos`,
  '-c:v',
  'libsvtav1',
  '-preset',
  '2',
  '-crf',
  '20',
  out('avif'),
])

for (const kind of ['avif', 'av1.mp4', 'hevc.mp4']) console.log(`${name}.${kind}: ${Math.round(statSync(out(kind)).size / 1024)} KB`)

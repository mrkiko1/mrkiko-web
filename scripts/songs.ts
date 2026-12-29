// Writes songs.json, covers/, large/, stills/, beats/ and tracks/ into me/ (or example/), in the order given. Each song is its Spotify link, for the
// title and cover, then a video or audio file of it on this computer:
//   bun scripts/songs.ts <spotify link> <file> <spotify link> <file>
import { execFileSync } from 'node:child_process'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { BANDS, BEATS } from '../src/music/beat'
import { levels, moves, pitches, prepare, punches, sample } from './covers'
import { folder } from './folder'
import { cut } from './parts'

declare const Bun: { Image: new (file: Uint8Array) => { avif(options: { quality: number }): { bytes(): Promise<Uint8Array> } } }

const given = process.argv.slice(2)
if (!given.length || given.length % 2) throw new Error('Give each song as a Spotify link and then a file')

// the most Cloudflare serves as one file
const LARGEST = 25 * 1024 * 1024

/** Spotify's servers time out now and then, so a failure on their side gets two more tries. */
async function get(address: string, tries = 3): Promise<Response> {
  const answer = await fetch(address, { signal: AbortSignal.timeout(10000) })
  if (answer.ok) return answer
  if (answer.status < 500 || tries <= 1) throw new Error(`${address} answered ${answer.status}`)
  await new Promise((resolve) => setTimeout(resolve, 1000))
  return get(address, tries - 1)
}

const probe = (file: string, show: string) =>
  execFileSync('ffprobe', ['-v', 'error', '-show_entries', show, '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim()

/** A picture of the video that far into it. */
const still = (file: string, at: number, width = 160) =>
  execFileSync('ffmpeg', ['-v', 'error', '-ss', `${at}`, '-i', file, '-frames:v', '1', '-vf', `scale=${width}:-2`, '-f', 'image2pipe', '-c:v', 'png', '-'])

const tracks = new URL('tracks/', folder)
const covers = new URL('covers/', folder)
const stills = new URL('stills/', folder)
const larger = new URL('large/', folder)
const beats = new URL('beats/', folder)

/** What the light follows in a song, read once here so the page never has to listen to its own sound. */
function beat(file: string) {
  const rate = 16020
  const only = (filter: string) => {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-af', filter, '-ac', '1', '-ar', `${rate}`, '-f', 'f32le', '-'], {
      maxBuffer: 128 * 1024 * 1024,
    })
    return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4)
  }
  const each = rate / BEATS
  const bands = [
    punches(only('lowpass=f=140'), each),
    levels(only('highpass=f=300,lowpass=f=2500'), each),
    levels(only('highpass=f=5000'), each),
    pitches(only('highpass=f=150'), each),
  ]
  return Uint8Array.from({ length: (bands[0]?.length ?? 0) * BANDS }, (_, i) => bands[i % BANDS]?.[Math.floor(i / BANDS)] ?? 0)
}

/** The file the page plays: the sound as it is, with a 480p picture only if the picture moves. */
function encode(file: string, moving: boolean, to: string) {
  const picture = moving ? ['-map', '0:v:0', '-vf', "scale=-2:'min(480,ih)'", '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-maxrate', '500k'] : []
  // in pieces of two seconds, each starting on a whole picture, so the page can fetch them one by one
  const rest = moving ? ['-bufsize', '1000k', '-pix_fmt', 'yuv420p', '-force_key_frames', 'expr:gte(t,n_forced*2)'] : []
  const pieces = moving
    ? ['-movflags', '+frag_keyframe+empty_moov+default_base_moof+negative_cts_offsets']
    : ['-movflags', '+empty_moov+default_base_moof', '-frag_duration', '2000000']
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, ...picture, ...rest, '-map', '0:a:0', '-c:a', 'copy', '-map_metadata', '-1', ...pieces, to])
}

async function read(spotify = '', file = '') {
  const id = spotify.match(/track\/(\w{22})/)?.[1]
  if (!id) throw new Error(`Not a Spotify track: ${spotify}`)

  const link = `https://open.spotify.com/track/${id}`
  const [page, { thumbnail_url }] = await Promise.all([
    get(`https://open.spotify.com/embed/track/${id}`).then((answer) => answer.text()),
    get(`https://open.spotify.com/oembed?url=${link}`).then((answer) => answer.json()),
  ])
  const data = page.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)?.[1]
  const song = data && JSON.parse(data).props.pageProps.state.data.entity
  if (!song) throw new Error(`Spotify's page for ${id} has changed, its title can't be read`)
  // the same picture at 640px
  const cover = await get(thumbnail_url.replace('ab67616d00001e02', 'ab67616d0000b273'))
  const { sharp, large, glow, accent } = await prepare(new Uint8Array(await cover.arrayBuffer()))

  const seconds = Number(probe(file, 'format=duration'))
  const moving =
    probe(file, 'stream=codec_type').includes('video') &&
    moves(await Promise.all([0.25, 0.5, 0.75].map((part) => sample(new Uint8Array(still(file, seconds * part)), 16))))

  const out = fileURLToPath(new URL(`${id}.mp4`, tracks))
  encode(file, moving, out)
  const { size } = await stat(out)
  const { type, head, pieces, parts } = cut(await readFile(out))
  // numbered from 000, the head, so they sort in the order they play
  for (const [i, piece] of [head, ...pieces].entries()) await writeFile(new URL(`${id}.${`${i}`.padStart(3, '0')}.m4s`, tracks), piece)
  if (size > LARGEST) throw new Error(`${song.name} came out at ${(size / 1024 / 1024).toFixed(1)} MB, Cloudflare takes 25`)
  await writeFile(new URL(`${id}.avif`, covers), sharp)
  await writeFile(new URL(`${id}.avif`, larger), large)
  await writeFile(new URL(`${id}.beat`, beats), beat(file))
  // what slides in while the video is on its way. A few seconds in, because films often open on black.
  if (moving) await writeFile(new URL(`${id}.avif`, stills), await new Bun.Image(new Uint8Array(still(file, 3, 640))).avif({ quality: 55 }).bytes())

  console.log(`${song.name}: ${moving ? 'video' : 'sound only'}, ${(size / 1024 / 1024).toFixed(1)} MB`)
  return {
    title: song.name,
    artist: song.artists.map((artist: { name: string }) => artist.name).join(', '),
    seconds: Math.round(seconds),
    accent,
    glow,
    link,
    id,
    moves: moving,
    type,
    parts,
  }
}

for (const dir of [tracks, covers, larger, stills, beats]) await mkdir(dir, { recursive: true })
// a song that got shorter would leave pieces behind
for (const name of await readdir(tracks)) if (name.endsWith('.m4s')) await rm(new URL(name, tracks))
// one at a time: ffmpeg already takes every core
const songs = []
for (let i = 0; i < given.length; i += 2) songs.push(await read(given[i], given[i + 1]))

await writeFile(new URL('songs.json', folder), `${JSON.stringify(songs, null, 2)}\n`)
// what is left over from songs that are gone
const kept = new Set(songs.map((song) => song.id))
for (const [dir, kind] of [
  [tracks, 'mp4'],
  [covers, 'avif'],
  [stills, 'avif'],
  [larger, 'avif'],
  [beats, 'beat'],
] as const)
  for (const name of await readdir(dir)) if (name.endsWith(`.${kind}`) && !kept.has(name.slice(0, -kind.length - 1))) await rm(new URL(name, dir))

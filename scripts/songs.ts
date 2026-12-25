// Writes songs.json and its covers into me/ (or example/), in the order given. Each song is its Spotify link, for the title and
// cover, then the YouTube upload that plays it, best from the artist's own channel:
//   bun scripts/songs.ts <spotify link> <youtube link> <spotify link> <youtube link>
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { moves, prepare, sample } from './covers'
import { folder } from './folder'

const links = process.argv.slice(2)
if (!links.length || links.length % 2) throw new Error('Give each song as a Spotify link and then a YouTube link')

/** Spotify's servers time out now and then, so a failure on their side gets two more tries. */
async function get(address: string, tries = 3): Promise<Response> {
  const answer = await fetch(address, { signal: AbortSignal.timeout(10000) })
  if (answer.ok) return answer
  if (answer.status < 500 || tries <= 1) throw new Error(`${address} answered ${answer.status}`)
  await new Promise((resolve) => setTimeout(resolve, 1000))
  return get(address, tries - 1)
}

async function read(spotify = '', video = '') {
  const track = spotify.match(/track\/(\w{22})/)?.[1]
  const youtube = video.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1]
  if (!track || !youtube) throw new Error(`Not a Spotify track and a YouTube video: ${spotify} ${video}`)

  const link = `https://open.spotify.com/track/${track}`
  const [page, { thumbnail_url }, { title, author_name }] = await Promise.all([
    get(`https://open.spotify.com/embed/track/${track}`).then((answer) => answer.text()),
    get(`https://open.spotify.com/oembed?url=${link}`).then((answer) => answer.json()),
    // answers with an error when the uploader doesn't allow embedding
    get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${youtube}`).then((answer) => answer.json()),
  ])
  const data = page.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)?.[1]
  const song = data && JSON.parse(data).props.pageProps.state.data.entity
  if (!song) throw new Error(`Spotify's page for ${track} has changed, its title can't be read`)
  // the same picture at 640px
  const cover = await get(thumbnail_url.replace('ab67616d00001e02', 'ab67616d0000b273'))
  const { sharp, glow, accent } = await prepare(new Uint8Array(await cover.arrayBuffer()))
  const stills = await Promise.all(
    ['hq1', 'hq2', 'hq3'].map(async (name) => sample(new Uint8Array(await (await get(`https://i.ytimg.com/vi/${youtube}/${name}.jpg`)).arrayBuffer()), 16)),
  )

  console.log(`${song.name}: "${title}" by ${author_name}`)
  return {
    title: song.name,
    artist: song.artists.map((artist: { name: string }) => artist.name).join(', '),
    seconds: Math.round(song.duration / 1000),
    accent,
    glow,
    link,
    youtube,
    moves: moves(stills),
    sharp,
  }
}

const songs = await Promise.all(Array.from({ length: links.length / 2 }, (_, i) => read(links[i * 2], links[i * 2 + 1])))
const covers = new URL('covers/', folder)
await rm(covers, { recursive: true, force: true })
await mkdir(covers)
await Promise.all(songs.map(({ youtube, sharp }) => writeFile(new URL(`${youtube}.avif`, covers), sharp)))
await writeFile(
  new URL('songs.json', folder),
  `${JSON.stringify(
    songs.map(({ sharp: _, ...song }) => song),
    null,
    2,
  )}\n`,
)

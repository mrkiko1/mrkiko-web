// Cuts a fragmented mp4 into files of a few seconds, so the page can fetch only the ones it is about to play (src/music/stream.ts).

type Box = { name: string; from: number; body: number; to: number }

/** The boxes lying side by side between two places of an mp4. */
function boxes(file: DataView, from = 0, to = file.byteLength): Box[] {
  const found: Box[] = []
  for (let at = from; at + 8 <= to; ) {
    const size = file.getUint32(at)
    if (size < 8) throw new Error('This mp4 has a box without a size')
    const name = String.fromCharCode(...new Uint8Array(file.buffer, file.byteOffset + at + 4, 4))
    found.push({ name, from: at, body: at + 8, to: at + size })
    at += size
  }
  return found
}

const inside = (file: DataView, box: Box, ...path: string[]): Box[] =>
  path.reduce((found, name) => found.flatMap((one) => boxes(file, one.body, one.to).filter((child) => child.name === name)), [box])

/** A field of a box whose layout moves when its version says the times are 64 bits wide. */
const wide = (file: DataView, box: Box) => file.getUint8(box.body) === 1

// a piece is at least this long, so a song is a few dozen files and not hundreds
const PIECE_SECONDS = 4

/**
 * The head of the file, which says what is in it, then its pieces in order, the second each piece starts at, and the codecs
 * a player has to be told.
 */
export function cut(bytes: Uint8Array) {
  const file = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const top = boxes(file)
  const moov = top.find((box) => box.name === 'moov')
  if (!moov) throw new Error('This mp4 has no moov')
  const scales = new Map(
    inside(file, moov, 'trak').map((track) => {
      const [head] = inside(file, track, 'tkhd')
      const [media] = inside(file, track, 'mdia', 'mdhd')
      if (!head || !media) throw new Error('This mp4 has a track without a header')
      return [file.getUint32(head.body + (wide(file, head) ? 20 : 12)), file.getUint32(media.body + (wide(file, media) ? 20 : 12))]
    }),
  )
  const starts = top
    .filter((box) => box.name === 'moof')
    .map((box) => {
      const [which] = inside(file, box, 'traf', 'tfhd')
      const [when] = inside(file, box, 'traf', 'tfdt')
      if (!which || !when) throw new Error('This mp4 has a piece without a time')
      const ticks = wide(file, when) ? Number(file.getBigUint64(when.body + 4)) : file.getUint32(when.body + 4)
      return [Math.round((ticks / (scales.get(file.getUint32(which.body + 4)) ?? 1)) * 1000) / 1000, box.from] as [number, number]
    })
  if (!starts.length) throw new Error('This mp4 is not in pieces')

  // H.264 says which kind it is in three bytes of its avcC box
  const head = Buffer.from(bytes.subarray(moov.from, moov.to))
  const avc = head.indexOf('avcC')
  const picture = avc < 0 ? '' : `avc1.${head.subarray(avc + 5, avc + 8).toString('hex')}, `

  const taken = starts.filter(([at], i) => i === 0 || Math.floor(at / PIECE_SECONDS) > Math.floor((starts[i - 1]?.[0] ?? 0) / PIECE_SECONDS))
  // the last piece ends with its sound and picture: what an mp4 writes after them is no part of a stream
  const end = top.findLast((box) => box.name === 'mdat')?.to ?? bytes.length
  return {
    type: `${avc < 0 ? 'audio' : 'video'}/mp4; codecs="${picture}mp4a.40.2"`,
    head: bytes.subarray(0, starts[0]?.[1]),
    pieces: taken.map(([, from], i) => bytes.subarray(from, taken[i + 1]?.[1] ?? end)),
    parts: taken.map(([at]) => at),
  }
}

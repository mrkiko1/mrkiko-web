import { beats, covers, large, pieces, stills, tracks } from '@me/files'
import songs from '@me/songs.json'

export type Song = (typeof songs)[number]

export const coverOf = (song: Song) => covers[`./covers/${song.id}.avif`]
/** What the light follows in it (beat.ts). */
export const beatOf = (song: Song) => beats[`./beats/${song.id}.beat`]
/** The cover for the expanded player. */
export const largeOf = (song: Song) => large[`./large/${song.id}.avif`]
/** A frame of its video, for a song that moves. */
export const stillOf = (song: Song) => stills[`./stills/${song.id}.avif`]
/** A song's files of a few seconds each, after the one that says what is in them. */
export const piecesOf = (song: Song) =>
  Object.entries(pieces)
    .filter(([name]) => name.startsWith(`./tracks/${song.id}.`))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, address]) => address)
/** The whole song in one file, for a browser that can't be fed its pieces. */
export const trackOf = (song: Song) => tracks[`./tracks/${song.id}.mp4`] ?? ''

/** The song at a place in an endless strip: past the last one it starts over, before the first one it wraps round. */
export const songAt = (slot: number) => songs[((slot % songs.length) + songs.length) % songs.length] as Song

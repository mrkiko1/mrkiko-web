import { covers } from '@me/files'
import songs from '@me/songs.json'

export type Song = (typeof songs)[number]

export const coverOf = (song: Song) => covers[`./covers/${song.youtube}.avif`]

/** The song at a place in an endless strip: past the last one it starts over, before the first one it wraps round. */
export const songAt = (slot: number) => songs[((slot % songs.length) + songs.length) % songs.length] as Song

/** How many readings of a song there are in a second, in its file in beats/. */
export const BEATS = 30

/** How many bytes one reading is: the bass's hit, the level of the middle and of the top, and how high it all sounds. */
export const BANDS = 4

/** A reading with every number from 0 to 1. */
export type Sound = [bass: number, middle: number, top: number, pitch: number]

/** What the song sounds like right now, once there is a song to ask. */
export type Beat = (() => Sound) | null

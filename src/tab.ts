import { content } from '@me/content'
import { useEffect } from 'react'
import { colors, type Status } from './discord/status'
import { type Song, songAt } from './music/songs'

const SIZE = 64

/** The picture as a circle with the status in its corner, the way Discord draws it. */
async function icon(avatar: string, status: Status) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = avatar.replace('&animated=true', '&animated=false')
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas for the icon')
  const circle = (x: number, y: number, radius: number) => {
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
  }
  context.save()
  circle(SIZE / 2, SIZE / 2, SIZE / 2)
  context.clip()
  context.drawImage(image, 0, 0, SIZE, SIZE)
  context.restore()
  context.globalCompositeOperation = 'destination-out'
  circle(50, 50, 16)
  context.fill()
  context.globalCompositeOperation = 'source-over'
  context.fillStyle = colors[status]
  circle(50, 50, 11)
  context.fill()
  return canvas.toDataURL('image/png')
}

/** What the browser's tab shows: the song while one plays, and the live Discord picture with its status. */
export function useTab(slot: number, playing: boolean, avatar: string | null | undefined, status: Status | undefined) {
  useEffect(() => {
    const { title, artist }: Song = songAt(slot)
    document.title = playing ? `${title} - ${artist}` : content.name
  }, [slot, playing])

  useEffect(() => {
    if (!avatar || !status) return
    let gone = false
    icon(avatar, status).then(
      (address) => {
        const link = document.querySelector<HTMLLinkElement>('link[rel=icon]')
        if (link && !gone) link.href = address
      },
      () => {}, // the saved icon stays
    )
    return () => {
      gone = true
    }
  }, [avatar, status])
}

/** The song's own colour, for sliders, selected text and focus rings (styles.css). */
export function useSongColour(slot: number) {
  useEffect(() => {
    const { style } = document.documentElement
    style.setProperty('--song', songAt(slot).accent)
    style.setProperty('--color-ring', songAt(slot).accent)
  }, [slot])
}

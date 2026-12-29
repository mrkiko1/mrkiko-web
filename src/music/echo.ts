import { type RefObject, useEffect, useState } from 'react'

/**
 * Paints the playing video onto a canvas: very small onto the wall behind the card, where it is blurred into light, and at its
 * `full` size onto the expanded player. It draws what the player already has, so it costs no download and can't fall out of
 * step. Says whether it is lit.
 */
export function useEcho(screen: RefObject<HTMLCanvasElement | null>, video: RefObject<HTMLVideoElement | null>, wanted: boolean, full = false) {
  const [lit, setLit] = useState(false)

  useEffect(() => {
    const canvas = screen.current
    const source = video.current
    const context = canvas?.getContext('2d', { alpha: false })
    if (!canvas || !source || !context || !wanted) return
    let frame = 0
    let drawn = -1
    const draw = () => {
      frame = requestAnimationFrame(draw)
      if (source.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || source.currentTime === drawn) return
      drawn = source.currentTime
      if (full && canvas.width !== source.videoWidth) {
        canvas.width = source.videoWidth
        canvas.height = source.videoHeight
      }
      context.drawImage(source, 0, 0, canvas.width, canvas.height)
      setLit(true)
    }
    draw()
    // the last frame stays while the light fades out
    return () => {
      cancelAnimationFrame(frame)
      setLit(false)
    }
  }, [screen, video, wanted, full])

  return lit && wanted
}

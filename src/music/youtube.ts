// The parts of YouTube's IFrame Player API the music card uses.

export type Player = {
  playVideo(): void
  pauseVideo(): void
  loadVideoById(id: string, startSeconds?: number): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  setVolume(percent: number): void
  mute(): void
  setPlaybackRate(rate: number): void
  /** Not in YouTube's docs, and the only way to keep its automatic captions off the video. */
  unloadModule?(name: 'captions'): void
  getCurrentTime(): number
  getDuration(): number
  destroy(): void
}

type Api = {
  Player: new (
    element: HTMLElement,
    options: {
      host: string
      width: string
      height: string
      videoId: string
      playerVars: Record<string, string | number>
      events: {
        onReady(event: { target: Player }): void
        onStateChange(event: { data: number }): void
        onApiChange?(event: { target: Player }): void
        onError(): void
      }
    },
  ) => Player
}

declare global {
  interface Window {
    YT?: Api
    onYouTubeIframeAPIReady?: () => void
  }
}

export const ENDED = 0
export const PLAYING = 1
export const PAUSED = 2

let loading: Promise<Api> | undefined

/** Fetched on the first play, so nobody talks to YouTube before that. */
export function loadYoutube(): Promise<Api> {
  loading ??= new Promise<Api>((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      loading = undefined // the next press tries again
      script.remove()
      reject(new Error('YouTube did not load'))
    }
    const timer = setTimeout(fail, 10000)
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer)
      if (window.YT) resolve(window.YT)
    }
    script.src = 'https://www.youtube.com/iframe_api'
    script.onerror = () => {
      clearTimeout(timer)
      fail()
    }
    document.head.append(script)
  })
  return loading
}

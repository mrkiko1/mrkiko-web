let pictured = () => {}
const discord = new Promise<void>((resolve) => {
  pictured = resolve
})

/** The header calls this once the Discord picture and its decoration can be shown. */
export const discordReady = () => pictured()

let finish = () => {}

/** Comes true once the page is loaded and the intro is over: the moment for everything big that can wait. */
export const settled = new Promise<void>((resolve) => {
  finish = resolve
})

export const introOver = () => {
  if (document.readyState === 'complete') finish()
  else window.addEventListener('load', () => finish(), { once: true })
}

/** Reports how much of the page has arrived, from 0 to 1, its off screen parts too. A part that fails counts as done. */
export function load(report: (share: number) => void) {
  const parts = [document.fonts.ready, discord, ...Array.from(document.images, (image) => image.decode())]
  let done = 0
  const settle = () => report(++done / parts.length)
  for (const part of parts) part.then(settle, settle)
}

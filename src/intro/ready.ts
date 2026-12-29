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

/** Comes true once the page has arrived, its off screen parts too. A part that fails counts as arrived. */
export function load() {
  return Promise.allSettled([document.fonts.ready, discord, ...Array.from(document.images, (image) => image.decode())])
}

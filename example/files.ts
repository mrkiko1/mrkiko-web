// the pictures and films in this folder, by their names
export { default as avatar } from './avatar.webp'
export const covers = import.meta.glob<string>('./covers/*.avif', { eager: true, query: '?url', import: 'default' })
// never inlined: the page's rules let it fetch files of its own and nothing else
export const beats = import.meta.glob<string>('./beats/*.beat', { eager: true, query: '?url&no-inline', import: 'default' })
export const large = import.meta.glob<string>('./large/*.avif', { eager: true, query: '?url', import: 'default' })
export const stills = import.meta.glob<string>('./stills/*.avif', { eager: true, query: '?url', import: 'default' })
export const pieces = import.meta.glob<string>('./tracks/*.m4s', { eager: true, query: '?url&no-inline', import: 'default' })
export const tracks = import.meta.glob<string>('./tracks/*.mp4', { eager: true, query: '?url', import: 'default' })
export const previews = import.meta.glob<string>('./previews/*', { eager: true, query: '?url', import: 'default' })

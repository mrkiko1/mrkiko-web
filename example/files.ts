// the pictures and films in this folder, by their names
export { default as avatar } from './avatar.webp'
export const covers = import.meta.glob<string>('./covers/*.avif', { eager: true, query: '?url', import: 'default' })
export const previews = import.meta.glob<string>('./previews/*', { eager: true, query: '?url', import: 'default' })

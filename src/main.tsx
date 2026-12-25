import { content } from '@me/content'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root is missing from index.html')

const app = (
  <StrictMode>
    <App />
  </StrictMode>
)

// the build ships prerendered HTML, the dev server ships an empty root
if (root.firstElementChild) hydrateRoot(root, app)
else createRoot(root).render(app)

// for whoever looks here, and those are the ones worth talking to
const { name, line, contacts, discord } = content
const github = contacts.find(({ icon }) => icon === 'github')?.href
const notes = [line, '', github && `Code: ${github}`, discord && `Found something broken? ${discord.handle} on Discord, I want to know.`]
console.log(`%c${name}%c\n${notes.filter((note) => note !== undefined).join('\n')}`, 'font: 600 28px system-ui', 'font: 14px/1.6 system-ui')

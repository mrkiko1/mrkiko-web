import { fileURLToPath } from 'node:url'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { folder } from './scripts/folder.ts'
import type { Content } from './src/content'

process.env.VITE_YEAR = `${new Date().getFullYear()}`

/** Fills in what index.html says about you. */
function head(): Plugin {
  const safe = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`)
  return {
    name: 'head',
    async transformIndexHtml(html) {
      const { content } = (await import(new URL('content.ts', folder).href)) as { content: Content }
      const words: Record<string, string> = { name: content.name, address: content.address, description: content.description }
      const early = content.discord ? ['https://api.lanyard.rest', 'https://cdn.discordapp.com'] : []
      return {
        html: html.replace(/%(name|address|description)%/g, (_, word: string) => safe(words[word] ?? '')),
        tags: early.map((href) => ({ tag: 'link', attrs: { rel: 'preconnect', href }, injectTo: 'head-prepend' })),
      }
    },
  }
}

export default defineConfig({
  plugins: [head(), react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  publicDir: fileURLToPath(new URL('public', folder)),
  resolve: { tsconfigPaths: true, alias: { '@me': fileURLToPath(folder).replace(/\/$/, '') } },
  // the live visitors, from worker/index.ts. Wrangler would rewrite the origin if it came with this server's host.
  server: { proxy: { '/here': { target: 'ws://localhost:4400', ws: true, changeOrigin: true } } },
  build: {
    // every browser in the build target preloads modules natively
    modulePreload: { polyfill: false },
  },
})

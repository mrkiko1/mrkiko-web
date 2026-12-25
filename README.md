# Portfolio

A one page portfolio with a music player, live Discord status and other visitors' cursors. Static HTML first, React on top.

![The top of the page: profile, stack, music player and homelab](.github/page.webp)

- Plays full songs from YouTube, and the page takes on the colours of the cover or the video
- A dock with the player once you scroll past it
- Project pictures that turn into short films on hover
- Your Discord picture, decoration, badges, status and activity, live through [Lanyard](https://github.com/Phineas/lanyard)
- How many others are on the page, and their cursors
- An intro that shows real loading progress, and nothing that moves for visitors who prefer less motion

Built with Vite, React, TypeScript, Tailwind CSS and Base UI. Runs on Cloudflare Workers.

## Start

You need [Bun](https://bun.sh) and Node 24.

```bash
bun install
bunx moon run web:dev
```

It opens with example content on http://localhost:5173.

## Make it yours

Copy the example. The page uses `me/` as soon as it exists, and git ignores it.

```bash
cp -r example me
```

| In `me/` | What it is |
|---|---|
| `content.ts` | Name, links, projects, everything written. The fields are explained in `src/content.ts` |
| `avatar.webp` | Shown when Discord has no picture or no answer |
| `public/` | Icons, and `preview.jpg` for link previews, 1200 by 630 |
| `songs.json`, `covers/` | Written by the command below |
| `previews/` | Written by the command below |

**Songs.** A Spotify link for the title and cover, then the YouTube link that plays it. Repeat for more songs. No API key needed.

```bash
bun scripts/songs.ts "spotify link" "youtube link"
```

**Project films.** One video in, a picture and two small films out. Needs ffmpeg.

```bash
bun scripts/preview.ts video.mp4 name
```

**Discord.** Join discord.gg/lanyard, then put your user id in `content.ts`.

## Deploy

Set a name and your domain in `wrangler.jsonc`, sign in once with `bunx wrangler login`, then:

```bash
bunx moon run web:deploy
```

It runs lint, types, tests and the build first. To run only those:

```bash
bunx moon run web:check
```

The visitor count and cursors come from a Durable Object. To have them while developing, run `bunx moon run web:here` next to the dev server, after one build.

## Good to know

- The player hides YouTube's own controls. That goes against YouTube's terms, so decide for yourself.
- Films don't play in Safari when a server ignores range requests. Workers do for static files, so the Worker cuts them itself.

## License

[MIT](LICENSE). The logos in `src/assets/logos` belong to their owners. The example's songs and covers are by [Broke For Free](https://brokeforfree.bandcamp.com), CC BY 4.0.

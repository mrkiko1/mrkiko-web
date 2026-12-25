<div align="center">

<img alt="The page: a profile, a music player and other visitors' cursors" src=".github/top.webp">

<h1>Portfolio</h1>

One page about you, with music, live Discord status<br>and the cursors of everybody else who is looking at it.

<p>
<img alt="React" src="https://img.shields.io/badge/React-1e1e21?style=for-the-badge&logo=react">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-1e1e21?style=for-the-badge&logo=typescript">
<img alt="Vite" src="https://img.shields.io/badge/Vite-1e1e21?style=for-the-badge&logo=vite">
<img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind%20CSS-1e1e21?style=for-the-badge&logo=tailwindcss">
<img alt="Bun" src="https://img.shields.io/badge/Bun-1e1e21?style=for-the-badge&logo=bun&logoColor=fbf0df">
<img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-1e1e21?style=for-the-badge&logo=cloudflareworkers">
<a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/MIT-323237?style=for-the-badge"></a>
</p>

</div>

<table>
<tr>
<td width="33%" valign="top"><b>Music</b><br>Full songs, and the page glows in the colours of the cover or the video.</td>
<td width="33%" valign="top"><b>Dock</b><br>The player follows you down the page.</td>
<td width="33%" valign="top"><b>Visitors</b><br>You see how many are here, and their cursors move live.</td>
</tr>
<tr>
<td width="33%" valign="top"><b>Discord</b><br>Your picture, badges, status and what you're up to, through <a href="https://github.com/Phineas/lanyard">Lanyard</a>.</td>
<td width="33%" valign="top"><b>Projects</b><br>Pictures that turn into short films on hover.</td>
<td width="33%" valign="top"><b>Intro</b><br>Your logos spin up while the page really loads, then land in place.</td>
</tr>
</table>

<p align="center"><img alt="The dock with a song's cover, title and controls" src=".github/dock.webp" width="420"></p>

## Start

You need [Bun](https://bun.sh) and Node 24.

```bash
bun install
bunx moon run web:dev
```

## Make it yours

Everything about you lives in one folder that git ignores. Copy the example and edit `me/content.ts`.

```bash
cp -r example me
```

<details>
<summary><b>Add your songs</b></summary>
<br>

A Spotify link for the title and cover, then the YouTube link that plays it. Repeat for more. No API key needed.

```bash
bun scripts/songs.ts "spotify link" "youtube link"
```

</details>

<details>
<summary><b>Add project films</b></summary>
<br>

One video in, a picture and two small films out. Needs ffmpeg. Use the name in `content.ts`.

```bash
bun scripts/preview.ts video.mp4 name
```

</details>

<details>
<summary><b>Connect Discord</b></summary>
<br>

Join discord.gg/lanyard and put your user id in `content.ts`. Until then `avatar.webp` is shown.

</details>

<details>
<summary><b>Icons and link preview</b></summary>
<br>

They are in `me/public`. `preview.jpg` is what chats show for a link, 1200 by 630.

</details>

## Deploy

Set a name and your domain in `wrangler.jsonc`, then:

```bash
bunx wrangler login
bunx moon run web:deploy
```

It only goes out if lint, types, tests and the build pass.

> [!NOTE]
> The player hides YouTube's own controls, which goes against YouTube's terms. Decide for yourself.

## License

[MIT](LICENSE) for the code. Not covered by it:

- The logos belong to their owners.
- "Over" in the screenshots, cover included, belongs to PureSnow.
- The two songs in `example/` and their covers are by [Broke For Free](https://brokeforfree.bandcamp.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

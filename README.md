<div align="center">

<img alt="The page: a profile, a music player and other visitors' cursors" src=".github/top.webp">

<h1>Portfolio</h1>

One page about you, with music, live Discord status<br>and the cursors of everybody else who is looking at it.

<p>
<img alt="React" src="https://img.shields.io/badge/React-1e1e21?style=flat&logo=react">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-1e1e21?style=flat&logo=typescript">
<img alt="Vite" src="https://img.shields.io/badge/Vite-1e1e21?style=flat&logo=vite">
<img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind%20CSS-1e1e21?style=flat&logo=tailwindcss">
<img alt="Bun" src="https://img.shields.io/badge/Bun-1e1e21?style=flat&logo=bun&logoColor=fbf0df">
<img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-1e1e21?style=flat&logo=cloudflareworkers">
<a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/MIT-323237?style=flat"></a>
</p>

</div>

<table>
<tr>
<td width="33%" valign="top"><b>Music</b><br>Your own songs, and the page glows in their colours and moves with the sound.</td>
<td width="33%" valign="top"><b>Dock</b><br>The player follows you down the page.</td>
<td width="33%" valign="top"><b>Visitors</b><br>Those who join see each other's cursors live. Off until they say yes.</td>
</tr>
<tr>
<td width="33%" valign="top"><b>Discord</b><br>Your picture, badges, status and what you're up to, through <a href="https://github.com/Phineas/lanyard">Lanyard</a>.</td>
<td width="33%" valign="top"><b>Projects</b><br>Pictures that turn into short films on hover.</td>
<td width="33%" valign="top"><b>Intro</b><br>Your picture and a spinner while the page really loads, then everything pops in.</td>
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

A Spotify link for the title and cover, then a video or audio file of the song. Repeat for more. Needs ffmpeg, no API key. A video that moves is shown at 480p, a still one is left out and only the sound is kept. Use music you may put on your site.

```bash
bun scripts/songs.ts "spotify link" song.mp4
```

</details>

<details>
<summary><b>Add project films</b></summary>
<br>

One video in, a picture and two small films out. Needs ffmpeg. Use the name in `content.ts`. A wide card needs `--poster 1224`, and `content.ts` takes the size of the picture.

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
bunx moon run web:deploy --force
```

It only goes out if lint, types, tests and the build pass.

## License

[MIT](LICENSE) for the code. Not covered by it:

- The logos belong to their owners.
- "Over" in the screenshots, cover included, belongs to PureSnow.
- The two songs in `example/` are made-up tones, there to be replaced by yours.

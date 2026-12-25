import { useEffect, useState } from 'react'

export type Status = 'online' | 'mobile' | 'idle' | 'dnd' | 'offline' | 'streaming'

export type Activity = {
  /** "Playing", "Listening to" and so on. */
  verb: string
  name: string
  lines: string[]
  image: string | null
  badge: string | null
  start: number | null
  end: number | null
}

export type Badge = { label: string; image: string }

export type Presence = {
  status: Status
  avatar: string | null
  decoration: string | null
  /** The badges anybody can look up. Discord keeps Nitro, boosts and quests to itself. */
  badges: Badge[]
  /** The server whose tag is worn next to the name. */
  tag: (Badge & { text: string }) | null
  activity: Activity | null
  custom: { text: string; emoji: string | null; emojiImage: string | null } | null
}

const CDN = 'https://cdn.discordapp.com'
// Discord's public badges in the order its profiles show them: the bit in public_flags, the name, and the picture's file
const flags: [bit: number, label: string, file: string][] = [
  [0, 'Discord Staff', '5e74e9b61934fc1f67c65515d1f7e60d'],
  [1, 'Partnered Server Owner', '3f9748e53446a137a052f3454e2de41e'],
  [18, 'Moderator Programs Alumni', 'fee1624003e2fee35cb398e125dc479b'],
  [2, 'HypeSquad Events', 'bf01d1073931f921909045f3a39fd264'],
  [6, 'HypeSquad Bravery', '8a88d63823d8a71cd5e390baa45efa02'],
  [7, 'HypeSquad Brilliance', '011940fd013da3f7fb926e4a1cd2e618'],
  [8, 'HypeSquad Balance', '3aa41de486fa12454c3761e8e223442e'],
  [3, 'Discord Bug Hunter', '2717692c7dca7289b35297368a940dd0'],
  [14, 'Discord Bug Hunter', '848f79194d4be5ff5f81505cbd0ce1e6'],
  [22, 'Active Developer', '6bdc42827a38498929a4920da12695d9'],
  [17, 'Early Verified Bot Developer', '6df5892e0f35b051f8b61eace34f4967'],
  [9, 'Early Supporter', '7060786766c9c840eb3019e725d2b358'],
]
const verbs: Record<number, string> = { 0: 'Playing', 1: 'Streaming', 2: 'Listening to', 3: 'Watching', 5: 'Competing in' }

type Raw = Record<string, unknown>
const object = (value: unknown): Raw => (typeof value === 'object' && value !== null ? (value as Raw) : {})
const text = (value: unknown, max = 128): string | null => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null)
const id = (value: unknown) => (typeof value === 'string' && /^\d{15,22}$/.test(value) ? value : null)
const hash = (value: unknown) => (typeof value === 'string' && /^\w{8,64}$/.test(value) ? value : null)
const time = (value: unknown) => (typeof value === 'number' && value > 0 ? value : null)

/** Discord names pictures three ways, and only these hosts are ever loaded. */
export function picture(value: unknown, application: unknown): string | null {
  if (typeof value !== 'string') return null
  const spotify = value.match(/^spotify:(\w+)$/)?.[1]
  if (spotify) return `https://i.scdn.co/image/${spotify}`
  if (/^mp:external\/[\w-]+\/[\w./%?=&:-]+$/.test(value)) return `https://media.discordapp.net/${value.slice(3)}`
  const app = id(application)
  return app && /^\d+$/.test(value) ? `${CDN}/app-assets/${app}/${value}.png?size=160` : null
}

/** Reads what Lanyard sends. Anything missing or odd is left out. */
export function readPresence(data: unknown): Presence | null {
  const root = object(data)
  const user = object(root.discord_user)
  const userId = id(user.id)
  if (!userId) return null

  const activities = (Array.isArray(root.activities) ? root.activities : []).slice(0, 20).map(object)
  const shown = activities.find((entry) => typeof entry.type === 'number' && entry.type in verbs && text(entry.name))
  const note = activities.find((entry) => entry.type === 4)
  const emoji = object(note?.emoji)
  const emojiId = id(emoji.id)

  const onlyMobile = root.active_on_discord_mobile === true && root.active_on_discord_desktop !== true && root.active_on_discord_web !== true
  const known = root.discord_status
  const status: Status =
    known === 'idle' || known === 'dnd' || known === 'online'
      ? shown?.type === 1
        ? 'streaming'
        : known === 'online' && onlyMobile
          ? 'mobile'
          : known
      : 'offline'

  const avatar = hash(user.avatar)
  const decoration = hash(object(user.avatar_decoration_data).asset)
  const assets = object(shown?.assets)
  const stamps = object(shown?.timestamps)
  const customText = text(note?.state) ?? ''
  const worn = typeof user.public_flags === 'number' && Number.isSafeInteger(user.public_flags) && user.public_flags > 0 ? user.public_flags : 0
  const guild = object(user.primary_guild)
  const [guildId, guildBadge, guildTag] = guild.identity_enabled === true ? [id(guild.identity_guild_id), hash(guild.badge), text(guild.tag, 8)] : []

  return {
    status,
    avatar: avatar && `${CDN}/avatars/${userId}/${avatar}.webp?size=160&animated=true`,
    decoration: decoration && `${CDN}/avatar-decoration-presets/${decoration}.png?size=160&passthrough=true`,
    // bitwise operators stop at 32 bits, Discord's flags don't
    badges: flags.filter(([bit]) => Math.floor(worn / 2 ** bit) % 2 === 1).map(([, label, file]) => ({ label, image: `${CDN}/badge-icons/${file}.png` })),
    tag:
      guildId && guildBadge && guildTag
        ? { text: guildTag, label: `Server tag: ${guildTag}`, image: `${CDN}/guild-tag-badges/${guildId}/${guildBadge}.png?size=64` }
        : null,
    activity: shown
      ? {
          verb: verbs[shown.type as number] ?? 'Playing',
          name: text(shown.name) ?? '',
          lines: [text(shown.details), text(shown.state)].filter((line) => line !== null),
          image: picture(assets.large_image, shown.application_id),
          badge: picture(assets.small_image, shown.application_id),
          start: time(stamps.start),
          end: time(stamps.end),
        }
      : null,
    custom:
      customText || emoji.name
        ? {
            text: customText,
            emoji: emojiId ? null : text(emoji.name, 16),
            emojiImage: emojiId && `${CDN}/emojis/${emojiId}.webp?size=48&animated=true`,
          }
        : null,
  }
}

/** Live presence over Lanyard's socket. Null until the first answer, and for good without an id. */
export function usePresence(userId: string): Presence | null {
  const [presence, setPresence] = useState<Presence | null>(null)

  useEffect(() => {
    if (!userId) return
    let socket: WebSocket
    let beat: ReturnType<typeof setInterval> | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let wait = 1000
    let gone = false

    const connect = () => {
      socket = new WebSocket('wss://api.lanyard.rest/socket')
      socket.onmessage = (event) => {
        let message: Raw
        try {
          message = object(JSON.parse(String(event.data)))
        } catch {
          return
        }
        if (message.op === 1) {
          const every = Number(object(message.d).heartbeat_interval) || 30000
          socket.send(JSON.stringify({ op: 2, d: { subscribe_to_id: userId } }))
          clearInterval(beat)
          beat = setInterval(() => socket.send(JSON.stringify({ op: 3 })), Math.max(every, 5000))
        } else if (message.op === 0) {
          wait = 1000
          setPresence(readPresence(message.d))
        }
      }
      socket.onclose = () => {
        clearInterval(beat)
        if (gone) return
        retry = setTimeout(connect, wait)
        wait = Math.min(wait * 2, 60000)
      }
    }
    connect()

    return () => {
      gone = true
      clearInterval(beat)
      clearTimeout(retry)
      socket.close()
    }
  }, [userId])

  return presence
}

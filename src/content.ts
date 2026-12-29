import type { LogoName } from './logos'

/** Everything on the page that is about you. It lives in me/, or in example/ until there is a me/. */
export type Content = {
  name: string
  /** One short line under the name. */
  line: string
  /** The site's address without a slash at the end. */
  address: string
  /** For search engines and link previews, under 160 characters. */
  description: string
  /** Live picture, status, badges and activity. The account has to be in discord.gg/lanyard. */
  discord?: { id: string; handle: string }
  /** Worn on avatar.webp while Discord has nothing to show: the address of one of its decorations. */
  decoration?: string
  /** Shows your time next to the line, as in "14:20 in Lisbon". */
  place?: { name: string; zone: string }
  contacts: Contact[]
  /** Sixteen logos fill the row, and phones show two rows of eight. */
  stack: LogoName[]
  /** A few paragraphs about you, above the music. */
  about?: string[]
  homelab?: Homelab
  sections: { title: string; projects: Project[] }[]
}

/** Without a link, a press copies the label. */
export type Contact = { icon: LogoName | 'mail'; label: string; href?: string }

export type Homelab = {
  name: string
  /** A small chip next to the name. */
  note?: string
  parts: { name: string; lines: string[]; detail?: string }[]
  /** One line under the parts about what changes next. */
  plan?: string
  logos: LogoName[]
}

export type Project = {
  name: string
  about: string
  stack: LogoName[]
  /** The card itself opens the first one. */
  links: [ProjectLink, ...ProjectLink[]]
  /** Files in previews/, made by scripts/preview.ts: how large the picture is, and what it shows for those who can't see it. */
  preview: { file: string; width: number; height: number; shows: string }
  /** Takes the whole row, with the picture above the words or beside them. */
  wide?: 'above' | 'beside'
}

export type ProjectLink = { kind: 'github' | 'website' | 'docs'; href: string }

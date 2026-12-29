import type { Content } from '../src/content'

// Copy this folder to me/ and make it yours. src/content.ts explains every field.
export const content: Content = {
  name: 'Kitty',
  line: 'Full stack napper.',
  address: 'https://example.com',
  description: 'What you make, in a sentence somebody would click on.',
  decoration: 'https://cdn.discordapp.com/avatar-decoration-presets/a_d3da36040163ee0f9176dfe7ced45cdc.png?size=160&passthrough=true',
  // for your live Discord picture, status and badges instead:
  // discord: { id: 'your user id', handle: 'your name there' },
  place: { name: 'Lisbon', zone: 'Europe/Lisbon' },
  contacts: [
    { icon: 'github', label: 'GitHub', href: 'https://github.com' },
    { icon: 'discord', label: 'copied_on_press' },
    { icon: 'mail', label: 'you@example.com', href: 'mailto:you@example.com' },
  ],
  stack: [
    'go',
    'rust',
    'typescript',
    'erlang',
    'python',
    'react',
    'nextjs',
    'tailwindcss',
    'postgresql',
    'redis',
    'cloudflare',
    'docker',
    'bun',
    'vite',
    'tauri',
    'webassembly',
  ],
  about: ['A few words about you: what you make, what you like and who should say hello.'],
  homelab: {
    name: 'A box under the desk',
    note: 'In progress',
    parts: [
      { name: 'Processor', lines: ['Some old Xeon'], detail: '18 cores, 36 threads' },
      { name: 'Memory', lines: ['32 GB'] },
      { name: 'Graphics', lines: ['Enough for a console'] },
      { name: 'Storage', lines: ['250 GB SSD', '2 TB HDD'] },
    ],
    logos: ['intel', 'amd'],
  },
  sections: [
    {
      title: "What I'm building",
      projects: [
        {
          name: 'Project one',
          about: 'What it does for people, in a sentence or two.',
          stack: ['go', 'postgresql', 'typescript', 'react'],
          links: [
            { kind: 'website', href: 'https://example.com' },
            { kind: 'docs', href: 'https://example.com/docs' },
          ],
          preview: { file: 'one', width: 600, height: 600, shows: 'A blue gradient, where your project goes' },
        },
        {
          name: 'Project two',
          about: 'Hover the card and its picture turns into a short film.',
          stack: ['rust', 'webassembly'],
          links: [{ kind: 'github', href: 'https://github.com' }],
          preview: { file: 'two', width: 600, height: 600, shows: 'A purple gradient, where your project goes' },
        },
        {
          name: 'Project three',
          about: 'This one takes the whole row.',
          stack: ['typescript', 'nextjs', 'tailwindcss', 'cloudflare'],
          links: [{ kind: 'github', href: 'https://github.com' }],
          preview: { file: 'three', width: 1224, height: 660, shows: 'An orange gradient, where your project goes' },
          wide: 'above',
        },
      ],
    },
  ],
}

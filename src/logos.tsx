import { Toolbar } from '@base-ui/react/toolbar'
import { cn } from 'cn'
import { Tip } from './tips/tip'

const files = import.meta.glob<string>('./assets/logos/*.svg', { eager: true, query: '?no-inline', import: 'default' })

// Width over height: wide logos are drawn wider and lower, so every logo covers the same area.
const logos = {
  amd: ['AMD', 4.17],
  bun: ['Bun', 1.14],
  cloudflare: ['Cloudflare', 2.21],
  dell: ['Dell', 1],
  discord: ['Discord', 1.29],
  docker: ['Docker', 1.39],
  erlang: ['Erlang', 1.58],
  github: ['GitHub', 1],
  go: ['Go', 2.65],
  intel: ['Intel', 2.55],
  nextjs: ['Next.js', 1],
  postgresql: ['PostgreSQL', 0.97],
  python: ['Python', 1],
  react: ['React', 1.11],
  redis: ['Redis', 1.16],
  rust: ['Rust', 1],
  spotify: ['Spotify', 1],
  tailwindcss: ['Tailwind CSS', 1.64],
  tauri: ['Tauri', 0.89],
  telegram: ['Telegram', 1],
  typescript: ['TypeScript', 1],
  vite: ['Vite', 1.04],
  webassembly: ['WebAssembly', 1],
} satisfies Record<string, [label: string, ratio: number]>

export type LogoName = keyof typeof logos

export function Logo({ name, size }: { name: LogoName; size: number }) {
  const stretch = Math.sqrt(logos[name][1])
  return (
    <img
      src={files[`./assets/logos/${name}.svg`]}
      alt=""
      width={Math.round(size * stretch)}
      height={Math.round(size / stretch)}
      draggable={false}
      className="pop"
    />
  )
}

/** The logos of what something is built with. One tab stop, arrow keys inside. */
export function Stack({
  label,
  names,
  size,
  className,
  tipClassName,
}: {
  label: string
  names: LogoName[]
  size: number
  className?: string
  tipClassName?: string
}) {
  return (
    <Toolbar.Root aria-label={label} className={cn('flex', className)}>
      {names.map((name) => (
        <Tip
          key={name}
          label={logos[name][0]}
          render={<Toolbar.Button />}
          className={cn('flex cursor-default items-center justify-center rounded-(--corner-control)', tipClassName)}
        >
          <Logo name={name} size={size} />
        </Tip>
      ))}
    </Toolbar.Root>
  )
}

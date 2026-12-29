import { useEffect, useState } from 'react'
import { Tip } from '../tips/tip'
import type { Presence } from './presence'

// 32px to point at and 44px to tap, without spreading the row out
const target =
  'late relative -my-0.5 h-8 cursor-default rounded-(--corner-control) pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5'

/** What Discord shows next to a name: the badges, and the tag of a server. They come in together once their pictures are there. */
export function Badges({ presence }: { presence: Presence | null }) {
  const [shown, setShown] = useState<{ badges: Presence['badges']; tag: Presence['tag'] }>({ badges: [], tag: null })

  useEffect(() => {
    if (!presence) return
    let gone = false
    const loads = async (address: string) => {
      const image = new Image()
      image.src = address
      return image.decode().then(
        () => true,
        () => false, // a badge without its picture is left out
      )
    }
    const { badges, tag } = presence
    Promise.all([tag, ...badges].map((badge) => badge && loads(badge.image))).then(([tagged, ...loaded]) => {
      if (!gone) setShown({ badges: badges.filter((_, index) => loaded[index]), tag: tagged ? tag : null })
    })
    return () => {
      gone = true
    }
  }, [presence])

  const { badges, tag } = shown
  if (!badges.length && !tag) return null
  return (
    <div className="flex items-center">
      {badges.map(({ label, image }) => (
        <Tip key={image} label={label} className={`${target} w-8`}>
          <img src={image} alt="" width={28} height={28} className="mx-auto size-7" />
        </Tip>
      ))}
      {tag && (
        <Tip label={tag.label} className={`${target} px-1`}>
          <span className="flex h-6 items-center gap-1 rounded-[6px] bg-card/60 pr-1.5 pl-1 backdrop-blur-[6px] text-sm leading-none font-semibold">
            <img src={tag.image} alt="" width={16} height={16} className="size-4" />
            {tag.text}
          </span>
        </Tip>
      )}
    </div>
  )
}

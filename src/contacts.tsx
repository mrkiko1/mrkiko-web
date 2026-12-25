import { content } from '@me/content'
import { CheckIcon, EnvelopeClosedIcon } from '@radix-ui/react-icons'
import { useEffect, useState } from 'react'
import type { Contact } from './content'
import { Logo } from './logos'
import { Tip } from './tips/tip'

const target = 'flex size-10 items-center justify-center rounded-(--corner-control) pointer-coarse:size-11'
const Icon = ({ name }: { name: Contact['icon'] }) =>
  name === 'mail' ? <EnvelopeClosedIcon aria-hidden className="pop size-6" /> : <Logo name={name} size={24} />

export function Contacts() {
  return (
    <ul data-intro-contacts className="-mx-2 flex">
      {content.contacts.map(({ icon, label, href }) => (
        <li key={label}>
          {href ? (
            <Tip label={label} className={target} render={<a href={href} />}>
              <Icon name={icon} />
            </Tip>
          ) : (
            <Copy icon={icon} text={label} />
          )}
        </li>
      ))}
    </ul>
  )
}

/** For names without a page to link to, like Discord's. */
function Copy({ icon, text }: { icon: Contact['icon']; text: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <Tip
      label={copied ? `Copied ${text}` : icon === 'discord' ? `Discord: ${text}` : text}
      className={target}
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => setCopied(true),
          () => {}, // the tooltip still shows the name to type
        )
      }
    >
      {copied ? <CheckIcon aria-hidden className="pop size-6" /> : <Icon name={icon} />}
    </Tip>
  )
}

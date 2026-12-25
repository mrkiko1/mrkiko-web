import { content } from '@me/content'
import { Clock } from './clock'
import { Contacts } from './contacts'
import { ActivityLine } from './discord/activity'
import { Badges } from './discord/badges'
import { Picture } from './discord/picture'
import type { Presence } from './discord/presence'

export function Header({ avatar, presence }: { avatar: string | null; presence: Presence | null }) {
  return (
    // the activity gets the room that is empty without it, so nothing moves when it arrives
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="flex items-center gap-4 max-sm:w-full">
        <Picture avatar={avatar} presence={presence} />
        <div data-intro-words className="flex h-14 min-w-0 flex-col justify-center gap-1">
          <div className="flex h-7 items-center gap-1">
            <h1 className="text-2xl leading-7 font-semibold tracking-tight">{content.name}</h1>
            <Badges presence={presence} />
          </div>
          <div className="flex h-5 items-center gap-2">
            <p className="leading-5 whitespace-nowrap text-muted-foreground">{content.line}</p>
            {content.place && <Clock place={content.place} status={presence?.status} />}
          </div>
        </div>
      </div>
      <div className="flex h-14 min-w-0 flex-1 items-center justify-end max-sm:order-last max-sm:h-11">
        <ActivityLine presence={presence} />
      </div>
      <Contacts />
    </header>
  )
}

import { content } from '@me/content'
import { useRef, useState } from 'react'
import { useAvatar } from './discord/picture'
import { usePresence } from './discord/presence'
import { Header } from './header'
import { Here } from './here/here'
import { Homelab } from './homelab'
import { Intro } from './intro/intro'
import { Stack } from './logos'
import type { Beat } from './music/beat'
import { Light } from './music/light'
import { Music } from './music/music'
import { Projects } from './projects'
import { Section } from './section'
import { useSongColour, useTab } from './tab'
import { TipLayer } from './tips/layer'

// the year it was built, so the page and its prerendered copy agree
const YEAR = import.meta.env.VITE_YEAR

export function App() {
  // how many songs past the first one, before it when negative
  const [slot, setSlot] = useState(0)
  const [playing, setPlaying] = useState(false)
  // the video's light, while a moving one plays
  const screen = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)
  // how hard the song's bass hits, asked by the light on every frame
  const beat = useRef<Beat>(null)
  const presence = usePresence(content.discord?.id ?? '')
  const avatar = useAvatar(presence)
  useTab(slot, playing, presence?.avatar, presence?.status)
  useSongColour(slot)

  return (
    <>
      <Intro avatar={avatar} />
      <Light slot={slot} playing={playing} live={live} screen={screen} beat={beat} />
      {/* centred on whole pixels, so 1px borders stay sharp on every window width */}
      <div className="relative ml-3 mb-24 w-[calc(100%-24px)] pt-6 sm:ml-[max(24px,round(down,50%-420px,1px))] sm:w-[min(840px,round(down,100%-48px,2px))] sm:pt-12">
        <main>
          <Header avatar={avatar} presence={presence} />
          <Section title="About me">
            <div className="space-y-3 text-pretty sm:col-span-2">
              {content.about?.map((words) => (
                <p key={words}>{words}</p>
              ))}
              <div data-intro-logos>
                <Stack
                  label="What I work with"
                  names={content.stack}
                  size={20}
                  // the first logo starts where the words do, not its button
                  className="-ml-1.5 flex-wrap max-sm:mx-0 max-sm:grid max-sm:grid-cols-8"
                  tipClassName="late size-8 pointer-coarse:size-11 max-sm:w-auto!"
                />
              </div>
            </div>
          </Section>
          <Music slot={slot} onSlot={setSlot} playing={playing} onPlaying={setPlaying} screen={screen} beat={beat} onLive={setLive} />
          {content.homelab && <Homelab {...content.homelab} />}
          <Projects />
        </main>
        <footer className="mt-12 border-t border-border py-4 text-sm text-muted-foreground">
          Copyright &copy; {content.name} {YEAR}
        </footer>
        <Here />
      </div>
      <TipLayer />
    </>
  )
}

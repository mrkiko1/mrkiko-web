import { content } from '@me/content'
import { FileTextIcon, GlobeIcon } from '@radix-ui/react-icons'
import { cn } from 'cn'
import { Card, CardContent, CardDescription, CardFooter, CardTitle } from '@/components/ui/card'
import type { ProjectLink, Project as ProjectType } from './content'
import { Logo, Stack } from './logos'
import { Preview } from './previews'
import { Section } from './section'
import { Tip } from './tips/tip'

const icons = {
  github: <Logo name="github" size={22} />,
  website: <GlobeIcon aria-hidden className="pop size-5.5" />,
  docs: <FileTextIcon aria-hidden className="pop size-5.5" />,
}
const nameOf = ({ kind, href }: ProjectLink) => (kind === 'github' ? 'GitHub' : kind === 'docs' ? 'Docs' : new URL(href).host)

export const Projects = () =>
  content.sections.map(({ title, projects }) => (
    <Section key={title} title={title}>
      {projects.map((project) => (
        <Project key={project.name} {...project} />
      ))}
    </Section>
  ))

/** The card opens its first link. Its picture sits inside it, as far from every edge as the words. */
function Project({ name, about, stack, links, preview, wide }: ProjectType) {
  const beside = wide === 'beside'
  return (
    <article
      className={cn('group/card flex rounded-(--corner-card) outline-offset-3 outline-ring has-[[data-main]:focus-visible]:outline-2', wide && 'sm:col-span-2')}
    >
      <Card
        className={cn(
          'gap-3 p-3 pb-1.25 hover:bg-accent hover:[--edge:var(--color-border-hover)] has-[[data-main]:active]:bg-active has-[[data-main]:active]:[--edge:var(--color-border-active)]',
          beside && 'md:grid md:grid-cols-[minmax(0,1fr)_520px] md:pb-3',
        )}
      >
        <Preview {...preview} />
        <CardContent className={beside ? 'md:order-first md:-mb-1.75' : ''}>
          <CardTitle>
            <a data-main href={links[0].href} className="outline-none after:absolute after:inset-0">
              {name}
            </a>
          </CardTitle>
          <CardDescription className="max-w-[60ch]">{about}</CardDescription>
          <CardFooter>
            <Stack
              label={`${name} is built with`}
              names={stack}
              size={22}
              className="relative -ml-1.5 flex-wrap"
              tipClassName="h-9 px-1.5 pointer-coarse:h-11"
            />
            <div className="relative -mr-1.5 flex shrink-0 items-center">
              {links.map((link, index) => (
                <Tip
                  key={link.href}
                  label={nameOf(link)}
                  tabIndex={index ? 0 : -1} // the title already opens the first one
                  className="flex h-9 items-center rounded-(--corner-control) px-1.5 pointer-coarse:h-11 pointer-coarse:px-2.5"
                  render={<a href={link.href} />}
                >
                  {icons[link.kind]}
                </Tip>
              ))}
            </div>
          </CardFooter>
        </CardContent>
      </Card>
    </article>
  )
}

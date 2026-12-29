import { Card, CardContent, CardFooter, CardTitle } from '@/components/ui/card'
import type { Homelab as HomelabType } from './content'
import { Stack } from './logos'
import { Section } from './section'

export function Homelab({ name, note, parts, plan, logos }: HomelabType) {
  return (
    <Section title="Homelab">
      <article className="flex sm:col-span-2">
        <Card className="p-3 pb-1.25">
          <CardContent>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <CardTitle>{name}</CardTitle>
              {note && <span className="flex h-6 items-center rounded-[6px] bg-active px-2 text-sm leading-none font-semibold">{note}</span>}
            </div>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-[2fr_1fr_1.5fr_1fr]">
              {parts.map((part) => (
                <div key={part.name} className="max-md:first:col-span-2">
                  <dt className="text-muted-foreground">{part.name}</dt>
                  <dd>
                    {part.lines.map((one) => (
                      <span key={one} className="block">
                        {one}
                      </span>
                    ))}
                    {part.detail && <span className="block text-muted-foreground">{part.detail}</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {plan && <p className="mt-3">{plan}</p>}
            <CardFooter>
              <Stack label="Hardware by" names={logos} size={22} className="-ml-1.5" tipClassName="h-9 px-1.5 pointer-coarse:h-11" />
            </CardFooter>
          </CardContent>
        </Card>
      </article>
    </Section>
  )
}

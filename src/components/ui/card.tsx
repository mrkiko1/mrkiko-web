import { cn } from 'cn'
import type { ComponentProps } from 'react'

function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="card"
      className={cn(
        'corner-apple ring relative flex w-full flex-col bg-card text-card-foreground transition-[background-color,box-shadow] duration-150 [--corner:var(--corner-card)]',
        className,
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('flex grow flex-col', className)} {...props} />
}

function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return <h3 data-slot="card-title" className={cn('text-xl leading-7 font-semibold tracking-tight', className)} {...props} />
}

function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="card-description" className={cn('mt-0.5 leading-6 text-pretty text-muted-foreground', className)} {...props} />
}

function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-footer" className={cn('mt-auto flex items-end justify-between gap-3 pt-1.5', className)} {...props} />
}

export { Card, CardContent, CardDescription, CardFooter, CardTitle }

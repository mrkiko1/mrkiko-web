import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { useEffect, useId } from 'react'
import { hide, rename, show } from './store'

/** A button or link that explains itself: at the mouse, beside it on keyboard focus, and above it when it is tapped. */
export function Tip({ label, render, ...props }: { label: string } & useRender.ComponentProps<'button'>) {
  const owner = useId()
  useEffect(() => rename(owner, label), [owner, label])
  useEffect(() => () => hide(owner), [owner])

  return useRender({
    defaultTagName: 'button',
    render,
    props: {
      'data-tip': '',
      ...mergeProps<'button'>(
        {
          'aria-label': label,
          ...(!render && { type: 'button' }),
          onPointerEnter: (event) => {
            if (event.pointerType === 'mouse') show({ owner, label })
          },
          onPointerLeave: (event) => {
            if (event.pointerType === 'mouse') hide(owner)
          },
          onPointerUp: (event) => {
            if (event.pointerType === 'touch') show({ owner, label, beside: { element: event.currentTarget, touch: true } })
          },
          onFocus: (event) => {
            if (event.currentTarget.matches(':focus-visible')) show({ owner, label, beside: { element: event.currentTarget, touch: false } })
          },
          onBlur: () => hide(owner),
        },
        props,
      ),
    },
  })
}

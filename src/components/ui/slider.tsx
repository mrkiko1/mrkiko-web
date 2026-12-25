import { Slider as SliderPrimitive } from '@base-ui/react/slider'
import { cn } from 'cn'
import { type PointerEvent, useRef } from 'react'

// the most the bar gives when it is pulled past an end, and how hard it resists on the way there
const GIVE = 14
const RESISTANCE = 70

/** Apple's kind: a thick bar with no knob, which swells under the pointer and stretches when it is dragged past an end. */
function Slider({ className, label, ...props }: SliderPrimitive.Root.Props<number> & { label: string }) {
  const bar = useRef<HTMLDivElement>(null)

  const hold = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const dragged = new AbortController()
    const { signal } = dragged
    const pull = ({ clientX }: { clientX: number }) => {
      const past = clientX > box.right ? clientX - box.right : Math.min(0, clientX - box.left)
      const give = Math.min(GIVE, box.width / 7) * (1 - 1 / (Math.abs(past) / RESISTANCE + 1))
      if (!bar.current) return
      bar.current.style.transformOrigin = past > 0 ? 'left' : 'right'
      bar.current.style.scale = past ? `${1 + give / box.width} ${1 - give / 60}` : ''
    }
    const release = () => {
      dragged.abort()
      if (bar.current) bar.current.style.scale = ''
    }
    window.addEventListener('pointermove', pull, { signal })
    window.addEventListener('pointerup', release, { signal })
    window.addEventListener('pointercancel', release, { signal })
  }

  return (
    <SliderPrimitive.Root data-slot="slider" className={cn('group/slider w-full', className)} {...props}>
      <SliderPrimitive.Control
        onPointerDown={hold}
        className="flex h-8 w-full cursor-pointer touch-none items-center select-none data-disabled:cursor-default pointer-coarse:h-11"
      >
        <SliderPrimitive.Track
          ref={bar}
          className="h-2 w-full rounded-full bg-white/22 outline-offset-3 outline-ring [transition:height_260ms_var(--ease-glide),background-color_200ms,scale_380ms_var(--ease-pop)] group-hover/slider:h-3 group-hover/slider:bg-white/28 group-data-disabled/slider:h-2 group-data-dragging/slider:h-3.5 group-data-dragging/slider:[transition:height_260ms_var(--ease-glide),background-color_200ms] has-focus-visible:outline-2"
        >
          <span className="absolute inset-0 overflow-hidden rounded-full">
            {/* it glides between two readings, and sticks to the finger while dragged */}
            <SliderPrimitive.Indicator className="h-full! bg-(--song) transition-[width] duration-200 ease-linear group-data-dragging/slider:transition-none" />
          </span>
          <SliderPrimitive.Thumb getAriaLabel={() => label} className="size-3 opacity-0" />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }

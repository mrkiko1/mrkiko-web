/**
 * SwiftUI's spring, from rest at 0 to 1. `duration` is how long it feels in seconds, `bounce` how much it swings past.
 * The maths is Apple's own, from "Animate with springs" (WWDC23): mass 1, stiffness (2 pi / duration)^2, damping 4 pi (1 - bounce) / duration.
 */
export function spring(duration: number, bounce: number) {
  const speed = (2 * Math.PI) / duration
  const damping = 1 - bounce
  const swing = speed * Math.sqrt(1 - damping ** 2)
  return (seconds: number) => {
    if (seconds <= 0) return 0
    const left = Math.exp(-damping * speed * seconds)
    if (!swing) return 1 - left * (1 + speed * seconds)
    return 1 - left * (Math.cos(swing * seconds) + ((damping * speed) / swing) * Math.sin(swing * seconds))
  }
}

/** How long until a spring is within a thousandth of where it is going. */
export function rest(duration: number, bounce: number) {
  const at = spring(duration, bounce)
  let seconds = duration * 3
  while (seconds > 0 && Math.abs(1 - at(seconds)) < 0.001) seconds -= duration / 200
  return seconds
}

/**
 * A spring for a target that keeps moving, like the mouse. It speeds up and slows down softly and never swings past.
 * Solved exactly, so it is as smooth at 30 frames a second as at 120.
 */
export function follower(pull: number) {
  let [at, speed] = [0, 0]
  return {
    get at() {
      return at
    },
    jump(to: number) {
      at = to
      speed = 0
    },
    /** `stiff` lets it change how stiffly it follows on the way, without a jerk. */
    step(to: number, seconds: number, stiff = pull) {
      const away = at - to
      const push = (speed + stiff * away) * seconds
      const fade = Math.exp(-stiff * seconds)
      at = to + (away + push) * fade
      speed = (speed - stiff * push) * fade
      return at
    },
  }
}

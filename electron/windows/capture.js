import { belongsToTarget, cursor, foreground, inspectWindow, windowAt } from './native.js'
import { isDown } from './input.js'
import { relativePoint } from './geometry.js'

export function captureClick(target, accept, fail) {
  let held = isDown(1)
  const timer = setInterval(() => {
    try {
      const pressed = isDown(1)
      const down = pressed && !held
      held = pressed
      if (!down) return
      const position = cursor()
      const window = inspectWindow()
      if (!belongsToTarget(target, window)) return
      if (windowAt(position) !== window.id || foreground() !== window.id) return
      const modal = window.id !== target.id
      if (modal && !window.title) return
      clearInterval(timer)
      accept(
        { ...relativePoint(position, window), modal, caption: (modal && window.title) || '' },
        window,
      )
    } catch (error) {
      clearInterval(timer)
      fail(error)
    }
  }, 8)
  return () => clearInterval(timer)
}

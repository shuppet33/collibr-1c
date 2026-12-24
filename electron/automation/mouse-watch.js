export function createMouseWatch({
  cursor,
  capture,
  pressed,
  modifiers,
  now = () => performance.now(),
}) {
  let position
  let snapshot
  let deadline

  function reset() {
    position = cursor()
    snapshot = null
  }

  function poll() {
    const point = cursor()
    const moved = position && (point.x !== position.x || point.y !== position.y)
    position = point
    if (pressed()) return 'manual'
    if (!snapshot && !moved) return
    const current = capture()
    if (!current) return 'manual'
    if (!snapshot) {
      snapshot = current
      deadline = now() + 5000
      return 'moving'
    }
    if (snapshot !== current) return 'manual'
    if (moved || modifiers()) deadline = now() + 5000
    if (now() >= deadline) return 'resume'
  }

  return {
    poll,
    reset,
    aim(point) {
      position = point
    },
  }
}

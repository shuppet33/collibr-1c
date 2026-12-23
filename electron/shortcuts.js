import { globalShortcut } from 'electron'
import { isDown } from './windows/input.js'

export function registerShortcuts(shortcuts, dispatch) {
  globalShortcut.unregisterAll()
  const conflicts = []
  const registered = new Set()
  for (const [action, key] of Object.entries(shortcuts)) {
    try {
      if (registered.has(key) || !globalShortcut.register(key, () => dispatch(action)))
        conflicts.push(key)
      else registered.add(key)
    } catch {
      conflicts.push(key)
    }
  }
  // Windows can reserve Ctrl+Shift+Esc. Only poll the emergency chord and F9.
  const timer = setInterval(() => {
    if (isDown(120) || (isDown(17) && isDown(16) && isDown(27))) dispatch('stop')
  }, 25)
  return {
    conflicts,
    dispose() {
      clearInterval(timer)
      globalShortcut.unregisterAll()
    },
  }
}

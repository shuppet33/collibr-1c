import { app, BrowserWindow, screen } from 'electron'
import { setTimeout as sleep } from 'node:timers/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createMonitor } from '../electron/monitor.js'
import { click } from '../electron/windows/input.js'
import { checkWindow } from '../electron/windows/geometry.js'
import { inspectWindow } from '../electron/windows/native.js'

app.setPath('userData', path.resolve('.smoke-monitor'))
async function test() {
  let confirmed = false
  const show = await createMonitor(() => {
    confirmed = true
  })
  const monitor = BrowserWindow.getAllWindows()[0]
  show({
    busy: true,
    data: { settings: { shortcuts: {} } },
    gate: 'exit',
    message: 'Проверьте документ и убедитесь, что он сохранён. Подтвердите выход кнопкой.',
  })
  monitor.focus()
  await sleep(500)
  const target = inspectWindow(monitor.getNativeWindowHandle().readUInt32LE())
  const origin = monitor.getContentBounds()
  const [x, y] = await monitor.webContents.executeJavaScript(
    "(()=>{const box=document.getElementById('exit').getBoundingClientRect();return [box.x+box.width/2,box.y+box.height/2]})()",
  )
  assert.ok(x > 0 && y > 0 && y < origin.height)
  const pos = screen.dipToScreenPoint({ x: origin.x + Math.round(x), y: origin.y + Math.round(y) })
  click(pos, target.id, () => checkWindow(target, inspectWindow()))
  await sleep(400)
  assert.ok(confirmed)
  console.log('PASS monitor button')
}
app
  .whenReady()
  .then(test)
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })

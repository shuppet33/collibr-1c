import { app, BrowserWindow } from 'electron'
import path from 'node:path'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { createWindow } from '../electron/windows.js'
import { createMonitor } from '../electron/monitor.js'
import { createDriver } from '../electron/automation/driver.js'
import { captureStatusItem, statusListWindow } from '../electron/windows/status-list.js'
import { cursor, foreground, inspectWindow, setCursor, windowAt } from '../electron/windows/native.js'
import { checkWindow, relativePoint } from '../electron/windows/geometry.js'
import { pointAt } from '../electron/windows/input.js'
import { validate } from '../electron/schema.js'

app.setPath('userData', path.resolve('.smoke-status-list'))
const handle = (win) => win.getNativeWindowHandle().readUInt32LE()
async function test() {
  const start = cursor()
  const panel = createWindow({ width: 640, height: 420, title: 'Collibr • Тест • Копия' })
  await panel.loadURL('data:text/html,<body>Form</body>')
  panel.setTitle('Collibr • Тест • Копия')
  panel.show()
  panel.focus()
  await sleep(350)
  const target = { ...inspectWindow(handle(panel)), test: true }
  const guard = () => checkWindow(target, inspectWindow())
  guard()
  const status = {
    ...relativePoint({ x: target.x + 100, y: target.y + 100 }, target),
    modal: false,
    caption: '',
  }
  const bounds = panel.getBounds()
  const box = { x: bounds.x + 80, y: bounds.y + 120, width: 220, height: 120, frame: false }
  const list = createWindow({ ...box, parent: panel })
  await list.loadURL(
    'data:text/html,<body onclick="document.body.textContent=1" style="margin:0;height:100vh">Status</body>',
  )
  list.setTitle('')
  list.showInactive()
  await sleep(250)
  const actual = inspectWindow(handle(list))
  const position = { x: actual.x + 55, y: actual.y + 65 }
  assert.throws(() => pointAt(position, target.id, guard), /перекрыта/)
  pointAt(position, actual.id, guard)
  const captured = captureStatusItem(target, status)
  assert.ok(captured.popup)
  const profile = {
    id: 'tmp',
    name: 'Test',
    exe: target.exe,
    test: true,
    points: [{ ...captured, id: 'sold', type: 'click', name: 'Sold', context: 'List' }],
  }
  const [location] = validate('profiles', [profile])[0].points
  assert.equal(statusListWindow(target, location).id, actual.id)
  const driver = createDriver(target, {}, status)
  driver.confirm('copy')
  const step = { type: 'click', point: 'sold', location }
  await driver.ready(step, { wait: sleep })
  await driver.perform(step, { ensureRunning() {}, wait: sleep })
  await sleep(200)
  assert.equal(await list.webContents.executeJavaScript('document.body.textContent'), '1')
  console.log('PASS owned status popup with parent focused, validated click')
  list.hide()
  panel.focus()
  await sleep(200)
  assert.throws(() => statusListWindow(target, location), /закрыт/)
  const other = createWindow({ ...box, alwaysOnTop: true })
  other.setTitle('')
  other.showInactive()
  await sleep(250)
  assert.equal(windowAt(position), handle(other))
  assert.throws(() => captureStatusItem(target, status), /нет списка/)
  assert.throws(() => statusListWindow(target, location), /перекрыт/)
  console.log('PASS closed list and unrelated overlay blocked')
  other.hide()
  const show = await createMonitor(() => {})
  show({ busy: true, data: { settings: { shortcuts: {} } }, message: 'Test' })
  await sleep(350)
  const monitor = BrowserWindow.getAllWindows().find(
    (win) => win !== panel && win !== list && win !== other,
  )
  const info = inspectWindow(handle(monitor))
  const covered = { x: info.x + 100, y: info.y + 100 }
  assert.equal(windowAt(covered), info.id)
  show.avoid(covered)
  assert.notEqual(windowAt(covered), info.id)
  console.log('PASS progress window moves away')
  if (foreground() === target.id) setCursor(start.x, start.y)
}
app
  .whenReady()
  .then(test)
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })

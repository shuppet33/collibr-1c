import { app } from 'electron'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import {
  windows,
  inspectWindow,
  activate,
  cursor,
  setCursor,
  foreground,
} from '../electron/windows/native.js'
import { click, press } from '../electron/windows/input.js'
import { checkWindow } from '../electron/windows/geometry.js'
import { paste } from '../electron/windows/paste.js'

app.setPath('userData', path.resolve('.smoke-probe'))
app
  .whenReady()
  .then(async () => {
    const initial = cursor()
    const child = spawn(process.execPath, ['tests/fixture.js'], { stdio: 'inherit' })
    try {
      let target
      for (let n = 0; n < 80; n++) {
        await sleep(100)
        target = windows().find((info) => info.pid === child.pid && info.title.endsWith('• Поиск'))
        if (target) break
      }
      assert.ok(target, 'Не открылась тестовая форма')
      console.log('Windows', target.id, target.width, target.height, target.dpi)
      activate(target.id)
      await sleep(700)
      const guard = () => checkWindow(target, inspectWindow())
      const scale = target.dpi / 96
      const point = { x: target.x + Math.round(150 * scale), y: target.y + Math.round(72 * scale) }
      click(point, target.id, guard)
      await sleep(120)
      await paste('Проверка', guard, sleep)
      press('Enter', guard)
      await sleep(120)
      assert.match(inspectWindow(target.id).title, /Поиск выполнен/)
      press('Tab', guard)
      await sleep(120)
      press('Enter', guard)
      await sleep(300)
      const result = inspectWindow(target.id)
      assert.match(result.title, /Оригинал выбран/)
      assert.throws(() => checkWindow({ ...target, id: 0 }, result))
      console.log('PASS', result.title)
      if (foreground() === target.id) setCursor(initial.x, initial.y)
      app.exit(0)
    } catch (error) {
      console.error(error)
      app.exit(1)
    } finally {
      child.kill()
    }
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })

import { app, BrowserWindow } from 'electron'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'

app.setPath('userData', path.resolve('.smoke-ui'))
app.on('web-contents-created', (_, contents) => {
  contents.on('console-message', (event) => console.log(event.message))
  contents.on('preload-error', (_, file, error) => console.error(file, error))
})
async function check() {
  await import('../electron/main.js')
  for (let n = 0; n < 80; n++) {
    await sleep(150)
    const panel = BrowserWindow.getAllWindows().find((item) => item.isVisible())
    if (!panel) continue
    const tabs = await panel.webContents.executeJavaScript(
      "document.querySelectorAll('nav button').length",
    )
    if (!tabs) continue
    assert.equal(tabs, 5)
    console.log('PASS 5 tabs')
    const text = await panel.webContents.executeJavaScript('document.body.innerText')
    assert.match(text, /Мастер калибровки/)
    await panel.webContents.executeJavaScript("document.querySelector('nav button').click()")
    await sleep(180)
    const order = await panel.webContents.executeJavaScript(
      "document.querySelector('textarea')?.placeholder",
    )
    assert.match(order, /ШЕР/)
    for (const [index, expected] of [
      [2, 'Экспорт JSON'],
      [3, 'Псевдонимы'],
      [4, 'Глобальные клавиши'],
      [1, 'Мастер калибровки'],
    ]) {
      await panel.webContents.executeJavaScript(
        `document.querySelectorAll('nav button')[${index}].click()`,
      )
      await sleep(100)
      const body = await panel.webContents.executeJavaScript('document.body.innerText')
      assert.ok(body.includes(expected), expected)
    }
    console.log('PASS preload, calibration and order screen')
    return
  }
  throw new Error('Не отобразилась панель приложения')
}
check()
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })

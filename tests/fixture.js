import { app, BrowserWindow } from 'electron'
import path from 'node:path'

app.setPath('userData', path.resolve('.smoke-fixture'))
app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      width: 750,
      height: 550,
      frame: false,
      webPreferences: { sandbox: true },
    })
    await win.loadFile(path.resolve('electron/form/index.html'))
    win.focus()
    console.log(process.pid, win.getTitle(), win.getNativeWindowHandle().readUInt32LE())
    setTimeout(() => app.quit(), 15000)
  })
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })

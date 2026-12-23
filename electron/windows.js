import { BrowserWindow } from 'electron'
import path from 'node:path'

export function createWindow(options) {
  const win = new BrowserWindow({
    ...options,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      ...options.webPreferences,
    },
  })
  win.setMenu(null)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.on('before-input-event', (event, input) => {
    if (input.control && ['+', '-', '=', '0'].includes(input.key)) event.preventDefault()
  })
  return win
}

export function createUi(panel, monitor) {
  let test
  function testHandle() {
    if (!test || test.isDestroyed()) return 0
    return test.getNativeWindowHandle().readUInt32LE()
  }
  async function openTest() {
    if (!testHandle()) {
      test = createWindow({ width: 760, height: 540, title: 'Collibr • Тест' })
      await test.loadFile(path.join(import.meta.dirname, 'form/index.html'))
    }
    test.show()
    return testHandle()
  }
  function show() {
    if (panel.isDestroyed()) return
    if (panel.isMinimized()) panel.restore()
    panel.show()
    panel.focus()
  }
  function send(view) {
    monitor?.(view)
    if (!panel.isDestroyed()) panel.webContents.send('collibr:state', view)
  }
  return { testHandle, openTest, show, send, avoidMonitor: monitor?.avoid }
}

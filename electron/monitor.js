import { ipcMain, screen } from 'electron'
import path from 'node:path'
import { createWindow } from './windows.js'

export async function createMonitor(confirmExit) {
  const area = screen.getPrimaryDisplay().workArea
  const width = 360
  const height = 172
  const monitor = createWindow({
    width,
    height,
    x: area.x + area.width - width,
    y: area.y + area.height - height,
    alwaysOnTop: true,
    focusable: true,
    skipTaskbar: true,
    minimizable: false,
    maximizable: false,
    webPreferences: { preload: path.join(import.meta.dirname, 'monitor.cjs') },
  })
  await monitor.loadFile(path.join(import.meta.dirname, 'monitor.html'))
  function confirm(event) {
    if (event.sender === monitor.webContents && event.senderFrame === monitor.webContents.mainFrame)
      confirmExit()
  }
  ipcMain.on('monitor:confirm-exit', confirm)
  monitor.on('closed', () => ipcMain.off('monitor:confirm-exit', confirm))
  return (view) => {
    if (monitor.isDestroyed()) return
    if (!view.busy || view.recording) {
      monitor.hide()
      return
    }
    const { pause, resume } = view.data.settings.shortcuts
    let keys = 'Стоп F9 · Пауза ' + pause + ' · Далее ' + resume
    if (view.gate === 'exit') keys = 'Оставить открытым — F9'
    monitor.webContents.send('progress', view.message, keys, view.gate === 'exit')
    if (!monitor.isVisible()) monitor.showInactive()
  }
}

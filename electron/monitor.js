import { ipcMain, screen } from 'electron'
import path from 'node:path'
import { createWindow } from './windows.js'

export async function createMonitor(confirmExit, resumePaused) {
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
  function resume(event) {
    if (event.sender === monitor.webContents && event.senderFrame === monitor.webContents.mainFrame)
      resumePaused?.()
  }
  ipcMain.on('monitor:resume-paused', resume)
  monitor.on('closed', () => ipcMain.off('monitor:resume-paused', resume))
  ipcMain.on('monitor:confirm-exit', confirm)
  monitor.on('closed', () => ipcMain.off('monitor:confirm-exit', confirm))
  function show(view) {
    if (monitor.isDestroyed()) return
    if (!view.busy || view.recording) {
      monitor.hide()
      return
    }
    const { pause, resume } = view.data.settings.shortcuts
    let keys = 'Стоп F9 · Пауза ' + pause + ' · Далее ' + resume
    if (view.gate === 'copy') keys = 'Стоп F9 · В открытой копии — ' + resume
    if (view.gate === 'exit') keys = 'Оставить открытым — F9'
    monitor.webContents.send(
      'progress',
      view.message,
      keys,
      view.gate === 'exit',
      view.state === 'paused',
    )
    if (!monitor.isVisible()) monitor.showInactive()
  }
  show.avoid = (position) => {
    if (monitor.isDestroyed() || !monitor.isVisible()) return
    const p = screen.screenToDipPoint(position)
    const box = monitor.getBounds()
    if (p.x < box.x || p.x >= box.x + box.width || p.y < box.y || p.y >= box.y + box.height) return
    const work = screen.getDisplayMatching(box).workArea
    let x = work.x
    if (p.x < work.x + box.width) x = work.x + work.width - box.width
    monitor.setPosition(x, box.y)
  }
  return show
}

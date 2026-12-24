import { app, dialog, ipcMain } from 'electron'
import path from 'node:path'
import { openStorage } from './storage.js'
import { createSession } from './session.js'
import { createUi, createWindow } from './windows.js'
import { createMonitor } from './monitor.js'

async function start() {
  const store = await openStorage(app.getPath('userData'))
  // Real operation must be enabled again after every restart.
  if (store.data.settings.mode === 'real')
    await store.save('settings', { ...store.data.settings, mode: 'test' })
  const panel = createWindow({
    width: 1030,
    height: 700,
    webPreferences: { preload: path.join(import.meta.dirname, 'preload.cjs') },
  })
  const ui = createUi(
    panel,
    await createMonitor(
      () => session.dispatch('confirmExit'),
      () => {
        if (session.view.state === 'paused') return session.dispatch('resume')
      },
    ),
  )
  const session = createSession(store, ui)
  const commands = [
    'snapshot',
    'openTest',
    'windows',
    'target',
    'createProfile',
    'selectProfile',
    'deleteProfile',
    'record',
    'probe',
    'parse',
    'read',
    'waiting',
    'resolve',
    'rule',
    'deleteUnmatched',
    'linkAlias',
    'setProductName',
    'replacement',
    'stock',
    'catalog',
    'transfer',
    'settings',
    'scenario',
    'start',
    'resume',
    'confirmExit',
    'pause',
    'stop',
  ]
  for (const name of commands) {
    ipcMain.handle('collibr:' + name, (event, value) => {
      if (event.sender !== panel.webContents || event.senderFrame !== panel.webContents.mainFrame)
        throw new Error('Нет доступа')
      return session.dispatch(name, value)
    })
  }
  panel.webContents.on('render-process-gone', () => session.dispatch('stop'))
  panel.webContents.on('did-start-navigation', () => session.dispatch('stop'))
  panel.on('close', (event) => {
    if (session.view.busy) {
      event.preventDefault()
      session.dispatch('stop')
      return
    }
    session.dispose()
  })
  panel.on('closed', async () => {
    await store.flush()
    app.quit()
  })
  await panel.loadFile(path.join(import.meta.dirname, '../dist/index.html'))
  ui.show()
}

if (!app.requestSingleInstanceLock()) app.quit()
else
  app
    .whenReady()
    .then(start)
    .catch((error) => {
      dialog.showErrorBox('Ошибка запуска Collibr', error.message)
      app.quit()
    })

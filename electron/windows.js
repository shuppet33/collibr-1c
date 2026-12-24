import { BrowserWindow, clipboard, dialog } from 'electron'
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
  async function confirmQuickStart({ target, data, order }) {
    show()
    const { mode, shortcuts } = data.settings
    let warning = 'Ввод в тестовую форму.'
    if (mode === 'real')
      warning = 'Подтвердите работу в тестовой базе 1С. Статус и сохранение могут провести документ.'
    const { response } = await dialog.showMessageBox(panel, {
      type: 'question',
      message: 'Запустить заявку и включить быстрый запуск?',
      detail: [
        warning,
        target.title,
        'Клиент ' + order.rows[0].raw + ' · Позиций — ' + (order.rows.length - 1),
        'Следующие заявки по ' +
          shortcuts.read +
          ' запустятся без просмотра, включая автоподбор и замены.',
      ].join('\n'),
      buttons: ['Запустить', 'Отмена'],
      defaultId: 1,
      cancelId: 1,
    })
    return response === 0
  }
  return {
    testHandle,
    openTest,
    show,
    send,
    readClipboard: () => clipboard.readText(),
    confirmQuickStart,
    avoidMonitor: monitor?.avoid,
  }
}

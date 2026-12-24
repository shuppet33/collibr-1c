import { app, BrowserWindow, screen } from 'electron'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import path from 'node:path'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createWindow, createUi } from '../electron/windows.js'
import { createSession } from '../electron/session.js'
import { createMonitor } from '../electron/monitor.js'
import { openStorage } from '../electron/storage.js'
import { click, pointAt } from '../electron/windows/input.js'
import { inspectWindow, sendInput, cursor, setCursor, foreground } from '../electron/windows/native.js'
import { checkWindow } from '../electron/windows/geometry.js'
import { pointNames } from '../shared/scenario.js'

app.setPath('userData', path.resolve('.smoke-workflow'))
async function until(predicate, view) {
  for (let tick = 0; tick < 1400; tick++) {
    if (predicate()) return
    if (view.state === 'error') throw new Error(view.message)
    await sleep(40)
  }
  throw new Error('Timeout ' + view.message + ' ' + view.log.slice(0, 4))
}
function event(type, flags, key = 0) {
  const input = Buffer.alloc(40)
  input.writeUInt32LE(type)
  input.writeUInt16LE(key, 8)
  let offset = 20
  if (type === 1) offset = 12
  input.writeUInt32LE(flags, offset)
  return input
}
async function run() {
  const initial = cursor()
  const folder = await mkdtemp(path.join(tmpdir(), 'collibr-flow-'))
  const storage = await openStorage(folder)
  const panel = createWindow({ width: 500, height: 350 })
  const ui = createUi(
    panel,
    await createMonitor(
      () => session.dispatch('confirmExit'),
      () => {
        if (session.view.state === 'paused') return session.dispatch('resume')
      },
    ),
  )
  const session = createSession(storage, ui)
  const { view, dispatch } = session
  const command = async (name, value) => {
    const response = await dispatch(name, value)
    if (response?.error) throw new Error(response.error)
  }
  try {
    await command('openTest')
    const target = view.target
    const form = BrowserWindow.getAllWindows().find(
      (win) => win.getNativeWindowHandle().readUInt32LE() === target.id,
    )
    const guard = () => checkWindow(target, inspectWindow())
    await sleep(400)
    async function position(id, win = form) {
      const [x, y] = await win.webContents.executeJavaScript(`(()=>{
 const r=document.getElementById('${id}').getBoundingClientRect()
 return [r.left+r.width/2,r.top+r.height/2]
 })()`)
      const origin = win.getContentBounds()
      return screen.dipToScreenPoint({ x: origin.x + Math.round(x), y: origin.y + Math.round(y) })
    }
    await command('createProfile', 'Test')
    assert.equal(view.data.settings.delay, 1200)
    await command('settings', { ...view.data.settings, delay: 500, speed: 55 })
    console.log('Test', target.width, target.height, target.dpi, 'conflicts', view.conflicts)
    function resume() {
      guard()
      const f8 = 119
      sendInput(2, Buffer.concat([event(1, 0, f8), event(1, 2, f8)]), 40)
    }
    for (const id of Object.keys(pointNames)) {
      if (id === 'sold') continue
      await command('record', id)
      form.focus()
      await until(() => foreground() === target.id, view)
      await sleep(140)
      const point = await position(id)
      pointAt(point, target.id, guard)
      guard()
      try {
        sendInput(1, event(0, 2), 40)
        await sleep(60)
      } finally {
        sendInput(1, event(0, 4), 40)
      }
      if (id === 'status') {
        await until(() => view.recording === 'sold', view)
        assert.equal(foreground(), target.id)
        pointAt(await position('sold'), target.id, guard)
        resume()
      }
      await until(() => !view.busy, view)
      assert.ok(
        view.data.profiles[0].points.some((row) => row.id === id),
        id,
      )
    }
    console.log('Recorded', view.data.profiles[0].points.length)
    assert.equal(view.data.profiles[0].points.length, 7)
    const savedPoints = structuredClone(view.data.profiles[0].points)
    await command('record', 'sold')
    await command('stop')
    assert.deepEqual(view.data.profiles[0].points, savedPoints)
    await command('probe', 'sold')
    await until(() => foreground() === target.id, view)
    pointAt(await position('status'), target.id, guard)
    resume()
    await until(() => !view.busy, view)
    assert.deepEqual(cursor(), await position('sold'))
    console.log('PASS status pair without switching windows, cancellation and hover probe')
    form.focus()
    await sleep(200)
    click(await position('reset'), target.id, guard)
    await sleep(350)
    console.log('Reset', form.getTitle(), inspectWindow(target.id).title)
    const products = [
      'Огурцы колючие',
      'Огурцы длинные',
      'Лук красный',
      'Свёкла',
      'Лук красный',
      'Укроп',
      'Банан',
      'Огурцы колючие',
    ]
    await command('catalog', {
      key: 'clients',
      list: [{ id: 'test', name: 'Тест ШЕР', aliases: ['ШЕР'] }],
    })
    const catalog = [...new Set(products)].map((name, index) => ({
      name,
      id: String(index),
      aliases: [],
    }))
    catalog[0].aliases = ['огурцы кол']
    catalog[0].replacementId = '1'
    catalog[1].aliases = ['огурцы длин']
    await command('catalog', {
      key: 'products',
      list: catalog,
    })
    await command(
      'parse',
      'Клиент ШЕР\nОГУР КОЛ\nогур дл\nкрасный лук\nСвекла\nУлк мелкий\nУкроп\nБнаан\nОгурцы колючие',
    )
    await command('rule', { action: 'save', group: 'Лук', targetId: '2', duration: 'today' })
    assert.equal(view.order.rows[5].id, '2')
    assert.ok(view.order.rows[5].ruleId)
    assert.equal(view.order.rows[7].status, 'Автоподбор')
    const options = { real: false, repeat: false, preview: true }
    await command('stock', { id: '0', inStock: true })
    await command('start', options)
    assert.equal(view.preview.filter((step) => step.includes('Ввести Огурцы колючие')).length, 2)
    await command('stock', { id: '0', inStock: false })
    await command('start', options)
    assert.equal(view.preview.filter((step) => step.includes('Оставить номенклатуру пустой')).length, 2)
    assert.ok(view.preview.length > 20)
    const source = view.order.source.replace('ОГУР КОЛ', 'Огурцы')
    await command('catalog', {
      key: 'products',
      list: [...view.data.products, { id: 'generic', name: '', aliases: ['Огурцы'] }],
    })
    await command('deleteUnmatched', { sourceId: 'generic', alias: 'Огурцы' })
    let confirmations = 0
    ui.readClipboard = () => source
    ui.confirmQuickStart = () => ++confirmations > 1
    const quick = () => dispatch('read', undefined, true)
    await command('waiting', false)
    await quick()
    assert.equal(confirmations, 0)
    await command('waiting', true)
    await command('read')
    assert.equal(confirmations, 0)
    assert.equal(view.order.rows[1].emptyGroup, true)
    assert.equal(view.busy, false)
    await quick()
    assert.equal(view.state, 'cancelled')
    assert.equal(view.busy, false)
    form.focus()
    await quick()
    assert.equal(confirmations, 2)
    assert.equal(view.busy, true, view.message)
    await until(() => view.current.startsWith('1/'), view)
    guard()
    const f9 = 120
    sendInput(2, Buffer.concat([event(1, 0, f9), event(1, 2, f9)]), 40)
    await until(() => !view.busy, view)
    assert.equal(view.state, 'cancelled')
    assert.ok(view.order.duplicate)
    assert.equal(view.data.history[0].last, '')
    console.log('PASS F9 before first click')
    const duplicate = await quick()
    assert.match(duplicate.error, /уже запускалась/)
    assert.equal(view.busy, false)
    ui.readClipboard = () => source.replace('Бнаан', 'Банан')
    form.focus()
    await quick()
    assert.equal(confirmations, 2)
    assert.equal(view.busy, true, view.message)
    console.log('PASS quick start, cancel, duplicate protection and next order')
    await until(() => view.current.startsWith('1/'), view)
    await sleep(120)
    guard()
    const point = cursor()
    setCursor(point.x + 20, point.y)
    await until(() => view.state === 'paused', view)
    assert.match(view.message, /5 секунд/)
    const first = view.current
    ui.readClipboard = () => 'Другой текст'
    await sleep(800)
    setCursor(point.x + 42, point.y)
    await sleep(4550)
    assert.equal(view.state, 'paused')
    assert.equal(view.current, first)
    await until(() => view.state === 'running', view)
    console.log('PASS automatic pause and five seconds after the last movement')
    await until(() => view.current.startsWith('3/'), view)
    await sleep(160)
    guard()
    setCursor(point.x + 28, point.y)
    await until(() => view.state === 'paused', view)
    const readClient = () =>
      form.webContents.executeJavaScript("document.querySelector('#client').value")
    const prefix = await readClient()
    assert.ok(prefix.length && prefix.length < 'Тест ШЕР'.length)
    const monitor = BrowserWindow.getAllWindows().find((win) => win !== panel && win !== form)
    await sleep(180)
    const continuePoint = await position('resume', monitor)
    assert.equal(await readClient(), prefix)
    click(continuePoint, monitor.getNativeWindowHandle().readUInt32LE(), guard)
    await sleep(650)
    assert.equal(view.state, 'running', view.log.slice(0, 5).join(' | '))
    console.log('PASS monitor resume within text input')
    await until(() => view.state === 'waitingForDocument', view)
    assert.equal(view.gate, 'copy')
    assert.match(form.getTitle(), /• Поиск выполнен$/)
    assert.equal(
      await form.webContents.executeJavaScript("document.querySelector('#client').value"),
      'Тест ШЕР',
    )
    click(await position('original'), target.id, guard)
    await until(() => form.getTitle().endsWith('• Оригинал выбран'), view)
    resume()
    await until(() => view.log.some((line) => line.includes('не подтверждает копию')), view)
    assert.equal(view.gate, 'copy')
    assert.match(form.getTitle(), /• Оригинал выбран$/)
    click(await position('copy'), target.id, guard)
    await until(() => form.getTitle().endsWith('• Копия'), view)
    assert.match((await dispatch('resume')).error, /открытую копию/)
    assert.equal(view.gate, 'copy')
    console.log('PASS Enter, manual selection, rejected early F8, manual copy')
    resume()
    await sleep(200)
    await until(() => view.current.includes('Добавить строку'), view)
    assert.equal(
      await form.webContents.executeJavaScript("document.querySelectorAll('tbody tr').length"),
      0,
    )
    console.log('PASS Ctrl+A, Delete cleared old rows')
    await until(
      () => view.current.includes('Строка 3/8') && view.current.includes('Добавить строку'),
      view,
    )
    const firstRows = await form.webContents.executeJavaScript(
      "[...document.querySelectorAll('tbody input')].map(input=>input.value)",
    )
    assert.deepEqual(firstRows, ['', products[1]])
    console.log('PASS rows added and filled one by one')
    await until(() => view.state === 'waitingForConfirmation' && view.message.includes('Сверьте'), view)
    const result = await form.webContents.executeJavaScript(`({
 client:document.querySelector('#client').value,
 comment:document.querySelector('#comment').value,
 products:[...document.querySelectorAll('tbody input')].map(input=>input.value)
 })`)
    assert.deepEqual(result, {
      client: 'Тест ШЕР',
      comment: '',
      products: ['', ...products.slice(1, -1), ''],
    })
    assert.match(form.getTitle(), /Последняя строка пуста/)
    form.webContents.on('before-input-event', (_, input) => {
      if (input.control && input.type === 'keyDown') console.log('Test keystroke', input.code)
    })
    resume()
    await until(() => view.gate === 'exit', view)
    assert.match(form.getTitle(), /Сохранено/)
    resume()
    await sleep(800)
    assert.equal(view.gate, 'exit')
    assert.match(form.getTitle(), /Сохранено/)
    console.log('PASS Ctrl+S and F8 cannot exit')
    const button = await position('exit', monitor)
    click(button, monitor.getNativeWindowHandle().readUInt32LE(), guard)
    await sleep(450)
    assert.notEqual(view.gate, 'exit', view.log.slice(0, 3).join(' '))
    await until(() => !view.busy, view)
    assert.equal(view.state, 'completed', view.message)
    assert.match(form.getTitle(), /Закрыто/)
    console.log('PASS', result, form.getTitle())
    if (foreground() === target.id) setCursor(initial.x, initial.y)
  } finally {
    session.dispose()
  }
}
app
  .whenReady()
  .then(run)
  .then(() => app.exit(0))
  .catch((error) => {
    console.error(error)
    app.exit(1)
  })

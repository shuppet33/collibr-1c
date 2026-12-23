import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { captureClick } from './windows/capture.js'
import { belongsToTarget, inspectWindow, windows, activate } from './windows/native.js'
import { checkSize, checkWindow, screenPoint } from './windows/geometry.js'
import { captureStatusItem, statusListWindow } from './windows/status-list.js'
import { pointAt } from './windows/input.js'
import { focusTarget } from './automation/driver.js'
import { pointNames } from '../shared/scenario.js'

export function createCalibration(session, ui) {
  const { data, view, save, update } = session
  let stop
  let onShortcut
  function list() {
    view.windows = windows().filter((win) => /\\1cv8(?:c|s)?\.exe$/i.test(win.exe))
    const test = inspectWindow(ui.testHandle())
    if (test) view.windows.unshift({ ...test, test: true })
  }
  function choose(id) {
    list()
    const window = view.windows.find((item) => item.id === id)
    if (!window) throw new Error('Целевое окно не найдено')
    view.target = { ...window, test: Boolean(window.test) }
    update('idle', 'Выбрано окно ' + window.title)
  }
  function current() {
    const profile = data.profiles.find((item) => item.id === data.settings.active)
    const target = view.target
    if (!profile || !target || target.exe !== profile.exe || target.test !== profile.test)
      throw new Error('Проверьте профиль и окно')
    checkWindow(target, inspectWindow(target.id))
    return profile
  }
  async function select(active) {
    if (active && !data.profiles.some((entry) => entry.id === active))
      throw new Error('Профиль не найден')
    await save('settings', { ...data.settings, active })
    update('idle', 'Выбор профиля сохранён')
  }
  async function create(name) {
    const target = view.target
    if (!target) throw new Error('Сначала выберите окно')
    const profile = { name, id: randomUUID(), exe: target.exe, test: target.test, points: [] }
    await save('profiles', [...data.profiles, profile])
    await select(profile.id)
  }
  async function remove() {
    const id = data.settings.active
    await select('')
    await save(
      'profiles',
      data.profiles.filter((entry) => entry.id !== id),
    )
  }
  function finish(state, message, showPanel = true) {
    stop?.()
    stop = null
    onShortcut = null
    view.busy = false
    view.recording = ''
    if (showPanel) ui.show()
    update(state, message)
  }
  function shortcut() {
    const key = data.settings.shortcuts.resume
    if (view.conflicts.includes(key))
      throw new Error('Измените занятую клавишу продолжения в настройках.')
    return key
  }
  function makePoint(id, location) {
    let context = 'Документ'
    if (id === 'client') context = 'Основное'
    if (location.modal) context = 'Дополнительное'
    if (location.popup) context = 'Список статусов'
    return { ...location, id, name: pointNames[id] || id, type: 'click', context }
  }
  async function savePoints(profile, additions) {
    const kept = profile.points.filter((item) => !additions.some((point) => point.id === item.id))
    const profiles = data.profiles.map((item) => {
      if (item.id === profile.id) return { ...profile, points: [...kept, ...additions] }
      return item
    })
    await save('profiles', profiles)
    finish('idle', 'Записано — ' + additions.map((point) => point.name).join(' и '))
  }
  function record(id) {
    const profile = current()
    const target = view.target
    if (id === 'sold') id = 'status'
    if (id === 'status') shortcut()
    const name = pointNames[id] || id
    if (!Object.hasOwn(pointNames, id) && !/^custom-[\w-]+$/.test(id))
      throw new Error('Недопустимая точка')
    focusTarget(target)
    view.recording = id
    view.busy = true
    update('calibrating', 'Нажмите «' + name + '» в целевом окне. F9 — отмена.')
    const fail = (error) => finish('error', error.message)
    stop = captureClick(
      target,
      async (location, parent) => {
        stop = null
        try {
          const point = makePoint(id, location)
          if (id !== 'status') return await savePoints(profile, [point])
          view.recording = 'sold'
          onShortcut = () => {
            const item = captureStatusItem(parent, point)
            return savePoints(profile, [point, makePoint('sold', item)])
          }
          update(
            'calibrating',
            'Наведите на «Реализовано» без клика и нажмите ' + shortcut() + '. Отмена — F9.',
          )
        } catch (error) {
          fail(error)
        }
      },
      fail,
    )
  }
  async function confirm() {
    if (!onShortcut) return
    const action = onShortcut
    onShortcut = null
    try {
      await action()
    } catch (error) {
      finish('error', error.message)
    }
  }
  async function probe(id) {
    const profile = current()
    const point = profile.points.find((item) => item.id === id)
    if (!point) throw new Error('Запишите точку')
    const target = view.target
    const anchor = profile.points.find((item) => item.id === 'status')
    let reference = point
    if (id === 'sold' && anchor) reference = anchor
    let window = inspectWindow(target.id)
    if (reference.modal)
      window = windows().find(
        (info) =>
          belongsToTarget(target, info) && info.title === reference.caption && info.id !== target.id,
      )
    if (!window) throw new Error('Откройте нужное окно')
    const key = id === 'sold' && shortcut()
    activate(window.id)
    if (key) {
      view.busy = true
      view.recording = 'probe-sold'
      onShortcut = () => {
        const parent = inspectWindow(window.id)
        checkWindow(window, parent)
        checkSize(reference.window, parent)
        function active() {
          if (point.popup) return statusListWindow(parent, point)
          return inspectWindow()
        }
        let list = parent
        if (point.popup) list = active()
        pointAt(screenPoint(point, list), list.id, () => checkWindow(list, active()))
        finish('idle', 'Курсор наведён на записанную точку. Проверьте «Реализовано».', false)
      }
      return update(
        'calibrating',
        'Раскройте статус вручную и нажмите ' + key + ' для наведения. Отмена — F9.',
      )
    }
    await sleep(200)
    pointAt(screenPoint(point, window), window.id, () => checkWindow(window, inspectWindow()))
  }
  return {
    list,
    choose,
    create,
    select,
    remove,
    record,
    probe,
    confirm,
    cancel() {
      if (stop || onShortcut) finish('cancelled', 'Калибровка отменена')
    },
  }
}

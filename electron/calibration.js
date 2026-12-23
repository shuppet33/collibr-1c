import { randomUUID } from 'node:crypto'
import { captureClick } from './windows/capture.js'
import { inspectWindow, windows, activate } from './windows/native.js'
import { checkWindow, screenPoint } from './windows/geometry.js'
import { pointAt } from './windows/input.js'
import { focusTarget } from './automation/driver.js'
import { pointNames } from '../shared/scenario.js'

export function createCalibration(session, ui) {
  const { data, view, save, update } = session
  let stop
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
  function finish(state, message) {
    stop?.()
    stop = null
    view.busy = false
    view.recording = ''
    ui.show()
    update(state, message)
  }
  function record(id) {
    const profile = current()
    const target = view.target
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
      async (location) => {
        try {
          let context = 'Документ'
          if (['copy', 'client'].includes(id)) context = 'Основное'
          if (location.modal) context = 'Дополнительное'
          const point = { ...location, id, name, type: 'click', context }
          const points = profile.points.filter((item) => item.id !== id)
          const profiles = data.profiles.map((item) => {
            if (item.id === profile.id) return { ...profile, points: [...points, point] }
            return item
          })
          await save('profiles', profiles)
          finish('idle', 'Записано — ' + name)
        } catch (error) {
          fail(error)
        }
      },
      fail,
    )
  }
  function probe(id) {
    const point = current().points.find((item) => item.id === id)
    if (!point) throw new Error('Запишите точку')
    const target = view.target
    let window = inspectWindow(target.id)
    if (point.modal)
      window = windows().find(
        (info) => info.pid === target.pid && info.title === point.caption && info.id !== target.id,
      )
    if (!window) throw new Error('Откройте нужное окно')
    activate(window.id)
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
    cancel() {
      if (stop) finish('cancelled', 'Калибровка отменена')
    },
  }
}

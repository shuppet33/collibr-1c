import { activate, belongsToTarget, cursor, inspectWindow, foreground } from '../windows/native.js'
import { checkSize, checkWindow, screenPoint } from '../windows/geometry.js'
import { click, pointAt, press } from '../windows/input.js'
import { paste } from '../windows/paste.js'
import { statusListWindow } from '../windows/status-list.js'
import { describe } from '../../shared/scenario.js'

export function prepare(plan, profile, target) {
  if (!target || !profile || target.exe !== profile.exe || target.test !== profile.test)
    throw new Error('Выберите окно и соответствующий профиль')
  const actual = inspectWindow(target.id)
  checkWindow(target, actual)
  const points = new Map(profile.points.map((point) => [point.id, point]))
  return plan.map((step) => {
    if (!step.point) return step
    const location = points.get(step.point)
    if (!location) throw new Error('Нужна калибровка — ' + describe(step))
    if (location.popup && step.point !== 'sold')
      throw new Error('Запишите точку заново — ' + describe(step))
    let preview = location.caption
    if (!location.modal) {
      const pos = screenPoint(location, actual)
      preview = pos.x + ', ' + pos.y
    }
    return { ...step, location, preview }
  })
}
export function focusTarget(target) {
  checkWindow(target, inspectWindow(target.id))
  if (foreground() !== target.id) activate(target.id)
}
export function createDriver(target, settings, statusPoint, blankLastRow = false, avoidMonitor) {
  let readyTitle = '• Заполнено'
  if (blankLastRow) readyTitle = '• Последняя строка пуста'
  let location
  let confirmedTitle
  let confirmedId
  let savingWindow
  let reviewedWindow
  function matchesWindow(point, actual) {
    if (point?.modal) return actual.id !== target.id && actual.title === point.caption
    return actual.id === target.id
  }
  function statusParent() {
    const parent = inspectWindow(confirmedId)
    if (
      !confirmedId ||
      !belongsToTarget(target, parent) ||
      !matchesWindow(statusPoint, parent) ||
      (confirmedTitle && parent.title !== confirmedTitle)
    )
      throw new Error('Окно подтверждённой копии изменилось. Выбор статуса отменён.')
    checkSize(statusPoint.window, parent)
    return parent
  }
  function context() {
    if (location?.popup) return statusListWindow(statusParent(), location)
    const actual = inspectWindow()
    if (!belongsToTarget(target, actual)) return null
    if (savingWindow) {
      checkWindow(savingWindow, actual)
      checkSize(savingWindow, actual)
      if (reviewedWindow && reviewedWindow.title !== actual.title)
        throw new Error('После проверки окно изменилось. Выход отменён.')
      return actual
    }
    if (!matchesWindow(location, actual)) return null
    if (location === statusPoint && confirmedId !== actual.id)
      throw new Error('Окно копии изменилось. Установка статуса отменена.')
    if (location) checkSize(location.window, actual)
    if (confirmedId === actual.id && confirmedTitle && actual.title !== confirmedTitle) {
      throw new Error('Заголовок подтверждённой копии изменился. Проверьте документ вручную.')
    }
    return actual
  }
  function confirm(gate) {
    const actual = inspectWindow()
    if (!belongsToTarget(target, actual)) throw new Error('Сначала активируйте выбранное окно')
    if (gate === 'copy') {
      if (target.test && !actual.title.endsWith('• Копия'))
        throw new Error('Тестовая форма не подтверждает копию')
      if (!matchesWindow(statusPoint, actual))
        throw new Error('Откройте копию в окне, где записана точка статуса')
      checkSize(statusPoint.window, actual)
      location = statusPoint
      confirmedId = actual.id
      if (!target.test) confirmedTitle = actual.title
    }
    if (target.test && gate === 'save' && !actual.title.endsWith(readyTitle))
      throw new Error('Таблица не готова. Проверьте форму')
  }
  function confirmExit(fromPanel) {
    if (!savingWindow) throw new Error('Сохранение ещё не запрошено')
    if (fromPanel) focusTarget(savingWindow)
    const actual = context()
    if (!actual) throw new Error('Активируйте сохранённый документ')
    if (target.test && !actual.title.endsWith('• Сохранено'))
      throw new Error('Тестовая форма не подтвердила сохранение')
    reviewedWindow = actual
  }
  async function ready(step, { pause, checkpoint, wait }) {
    if (step.location) location = step.location
    if (step.gate === 'copy' || step.type === 'waitForWindow') return
    if (location?.popup) {
      const parent = statusParent()
      avoidMonitor?.({
        x: parent.x + location.popup.dx + location.x,
        y: parent.y + location.popup.dy + location.y,
      })
    }
    if (location?.modal && !context()) await wait(200)
    while (!context()) {
      pause('Окно или контекст изменились. Верните фокус и продолжите вручную.')
      await checkpoint()
    }
  }
  async function perform(step, { ensureRunning, wait }) {
    function guard() {
      ensureRunning()
      const window = context()
      if (!window) throw new Error('Ввод прерван — окно потеряло фокус')
      return window
    }
    if (step.type === 'waitForWindow') {
      for (let ms = 0; ms < settings.timeout; ms += 50) {
        const window = inspectWindow()
        if (window?.pid === target.pid && window.exe === target.exe && window.title.includes(step.value))
          return
        await wait(50)
      }
      throw new Error('Истекло время ожидания окна ' + step.value)
    }
    if (step.type === 'hotkey') {
      if (['Ctrl+A', 'Delete'].includes(step.value)) {
        const actual = guard()
        if (location?.id !== 'firstRow' || actual.id !== confirmedId)
          throw new Error('Проверьте окно копии и колонку «Номенклатура»')
        if (target.test && step.value === 'Delete' && !actual.title.endsWith('• Выделено'))
          throw new Error('Тестовые строки не выделены')
      }
      if (step.value === 'Escape' && !reviewedWindow) throw new Error('Выход не подтверждён')
      if (step.value === 'Ctrl+S') {
        const actual = guard()
        if (target.test && !actual.title.endsWith(readyTitle)) throw new Error('Таблица не заполнена')
        if (!target.test && actual.id !== confirmedId) throw new Error('Окно копии изменилось')
        press(step.value, guard)
        savingWindow = actual
        return
      }
      return press(step.value, guard)
    }
    if (step.type === 'typeText') return paste(step.value, guard, wait, settings.speed)
    if (step.type === 'clearField') {
      press('Ctrl+A', guard)
      await wait(90)
      return press('Backspace', guard)
    }
    const window = guard()
    const position = screenPoint(location, window)
    avoidMonitor?.(position)
    const stable = () => {
      const now = guard()
      if (now.id !== window.id || now.x !== window.x || now.y !== window.y)
        throw new Error('Во время клика окно переместилось')
    }
    if (step.type === 'moveMouse') return pointAt(position, window.id, stable)
    // Give the operator a chance to stop after seeing where the cursor landed.
    pointAt(position, window.id, stable)
    await wait(500)
    const current = cursor()
    if (current.x !== position.x || current.y !== position.y) {
      throw new Error('Курсор перемещён вручную. Клик отменён.')
    }
    click(position, window.id, stable, step.type === 'rightClick')
    if (step.point === 'sold') location = statusPoint
    if (step.type === 'doubleClick') {
      await wait(80)
      click(position, window.id, stable)
    }
  }
  return { confirm, confirmExit, ready, perform }
}

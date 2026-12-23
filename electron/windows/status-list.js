import { checkSize, checkWindow, relativePoint, screenPoint } from './geometry.js'
import { cursor, foreground, inspectWindow, popupClass, windowAt } from './native.js'

function checkFocus(parent, list) {
  const active = foreground()
  if (active !== parent.id && active !== list.id)
    throw new Error('Окно документа потеряло фокус. Откройте список статусов заново.')
}

export function captureStatusItem(parent, status) {
  const actual = inspectWindow(parent.id)
  checkWindow(parent, actual)
  checkSize(parent, actual)
  const position = cursor()
  const id = windowAt(position)
  if (id === parent.id) {
    checkFocus(parent, actual)
    const point = relativePoint(position, actual)
    if (point.x === status.x && point.y === status.y)
      throw new Error('Курсор остался на поле статуса. Наведите его на пункт «Реализовано».')
    return { ...point, modal: status.modal, caption: status.caption }
  }
  const list = inspectWindow(id)
  const className = popupClass(actual, list)
  if (!className)
    throw new Error('Под курсором нет списка выбранного документа. Запишите статус заново.')
  checkFocus(actual, list)
  return {
    ...relativePoint(position, list),
    modal: true,
    caption: list.title,
    popup: { dx: list.x - actual.x, dy: list.y - actual.y, className },
  }
}

export function statusListWindow(parent, point) {
  const { dx, dy, className } = point.popup
  const x = parent.x + dx
  const y = parent.y + dy
  const position = screenPoint(point, { ...point.window, x, y })
  const list = inspectWindow(windowAt(position))
  if (
    !list ||
    list.x !== x ||
    list.y !== y ||
    list.title !== point.caption ||
    popupClass(parent, list) !== className
  )
    throw new Error(
      'Список статусов закрыт, смещён или перекрыт. Клик отменён. Проверьте копию и калибровку статуса.',
    )
  checkFocus(parent, list)
  checkSize(point.window, list)
  return list
}

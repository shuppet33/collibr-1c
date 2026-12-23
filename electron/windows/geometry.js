export function checkWindow(target, actual) {
  if (
    !actual ||
    actual.id !== target.id ||
    actual.pid !== target.pid ||
    !actual.exe ||
    actual.exe !== target.exe
  ) {
    throw new Error('Целевое окно недоступно или потеряло фокус')
  }
}
export function checkSize(reference, actual) {
  for (const key of ['width', 'height', 'dpi', 'monitorDpi']) {
    if (!actual[key] || reference[key] !== actual[key]) {
      throw new Error(
        'Размер окна или DPI изменились. Выберите другой профиль либо повторите калибровку.',
      )
    }
  }
}
export function screenPoint(point, actual) {
  checkSize(point.window, actual)
  if (point.x < 0 || point.y < 0 || point.x >= actual.width || point.y >= actual.height)
    throw new Error('Точка вне окна')
  return { x: actual.x + point.x, y: actual.y + point.y }
}
export function relativePoint(position, window) {
  const { x, y, width, height, dpi, monitorDpi } = window
  const point = {
    x: position.x - x,
    y: position.y - y,
    window: { x, y, width, height, dpi, monitorDpi },
  }
  screenPoint(point, window)
  return point
}

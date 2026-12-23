export const pointNames = {
  client: 'Поиск клиента',
  copy: 'Копировать документ',
  status: 'Поле статуса',
  sold: 'Реализовано',
  comment: 'Комментарий',
  goods: 'Вкладка товаров',
  firstRow: 'Номенклатура — первая строка',
  add: 'Добавить строку',
}
export const mouseTypes = ['click', 'rightClick', 'doubleClick', 'moveMouse']
export const allowedKeys = ['Enter', 'Tab', 'Backspace', 'Down', 'Up', 'Shift+Tab', 'Insert', 'F4']
const click = (point) => ({ type: 'click', point })
export const defaultScenario = [
  click('client'),
  { type: 'clearField' },
  { type: 'typeText', value: '{clientName}' },
  { type: 'pause', value: 'Выберите оригинал вручную и продолжите', gate: 'document' },
  click('copy'),
  {
    type: 'pause',
    gate: 'copy',
    value:
      'Проверьте, что открыта новая копия. Разрешить статус «Реализовано» и удаление старых строк в копии?',
  },
  click('status'),
  click('sold'),
  click('comment'),
  { type: 'clearField' },
  click('goods'),
  click('firstRow'),
  { type: 'hotkey', value: 'Ctrl+A' },
  { type: 'hotkey', value: 'Delete' },
  { type: 'repeat', steps: [click('add')] },
  click('firstRow'),
  {
    type: 'repeat',
    steps: [
      { type: 'typeText', value: '{productName}' },
      { type: 'hotkey', value: 'Enter' },
    ],
    between: 'Down',
  },
  {
    type: 'verify',
    value: 'Сверьте клиента, статус, комментарий и все строки. Подтвердить сохранение копии?',
    gate: 'save',
  },
  { type: 'hotkey', value: 'Ctrl+S' },
  {
    type: 'verify',
    gate: 'exit',
    value: 'Проверьте документ и убедитесь, что он сохранён. Подтвердите выход кнопкой.',
  },
  { type: 'hotkey', value: 'Escape' },
]
const actions = {
  leaveBlank: 'Оставить номенклатуру пустой',
  click: 'Нажать',
  doubleClick: 'Двойной клик',
  rightClick: 'Правый клик',
  moveMouse: 'Навести',
  hotkey: 'Клавиши',
  clearField: 'Очистить поле',
  typeText: 'Ввести',
  pause: 'Пауза',
  verify: 'Проверка',
  wait: 'Пауза, мс',
  waitForWindow: 'Ожидание окна',
}
export function describe(step) {
  let row = ''
  if (step.productIndex) row = 'Строка ' + step.productIndex + '/' + step.productsCount + ' ·'
  return [row, actions[step.type], pointNames[step.point] || step.point, step.value]
    .filter(Boolean)
    .join(' ')
}
export function pointsFor(steps) {
  const result = new Set()
  for (const step of steps) {
    if (step.point) result.add(step.point)
    if (step.steps) for (const child of step.steps) if (child.point) result.add(child.point)
  }
  return [...result]
}

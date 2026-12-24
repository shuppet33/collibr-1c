import { cursor, keyState, mapVirtualKey, sendInput, setCursor, windowAt } from './native.js'

const inputSize = 40 // sizeof(INPUT) on Win64, union at byte 8
const keyCodes = {
  'Ctrl+A': [17, 65],
  'Ctrl+S': [17, 83],
  Enter: [13],
  Tab: [9],
  Backspace: [8],
  Delete: [46],
  Down: [40],
  Up: [38],
  Escape: [27],
  'Shift+Tab': [16, 9],
  Insert: [45],
  F4: [115],
}
function send(events) {
  const count = sendInput(events.length, Buffer.concat(events), inputSize)
  if (count !== events.length) throw new Error('Windows отклонила ввод. Проверьте уровень прав.')
}
function keyEvent(code, flags) {
  const input = Buffer.alloc(inputSize)
  input.writeUInt32LE(1)
  input.writeUInt16LE(code, 8)
  if (code) input.writeUInt16LE(mapVirtualKey(code, 0), 10)
  if ([38, 40, 45, 46].includes(code)) flags |= 1
  input.writeUInt32LE(flags, 12)
  return input
}
function mouseEvent(flags) {
  const input = Buffer.alloc(inputSize)
  input.writeUInt32LE(flags, 20)
  return input
}
export function isDown(key) {
  return keyState(key) < 0
}
function checkModifiers() {
  if ([16, 17, 18, 91, 92, 1, 2].some(isDown))
    throw new Error('Отпустите кнопки мыши и клавиши-модификаторы')
}
export function press(keys, guard) {
  const codes = keyCodes[keys]
  if (!Array.isArray(codes)) throw new Error('Недопустимое сочетание клавиш')
  const down = codes.map((code) => keyEvent(code, 0))
  const up = codes.toReversed().map((code) => keyEvent(code, 2))
  guard()
  checkModifiers()
  send([...down, ...up])
}
export function pointAt(position, id, guard) {
  guard()
  if (windowAt(position) !== id)
    throw new Error(
      'Точка перекрыта другим окном. Клик отменён. Уберите перекрывающее окно и проверьте точку через «Навести».',
    )
  if (!setCursor(position.x, position.y)) throw new Error('Не удалось переместить курсор')
}
export function click(position, id, guard, right = false) {
  pointAt(position, id, guard)
  clickHere(position, id, guard, right)
}
export function clickHere(position, id, guard, right = false) {
  let flags = [2, 4]
  if (right) flags = [8, 16]
  guard()
  checkModifiers()
  const current = cursor()
  if (current.x !== position.x || current.y !== position.y || windowAt(current) !== id) {
    throw new Error('Курсор сдвинут или окно перекрыто')
  }
  send(flags.map(mouseEvent))
}
export function typeCharacter(character, guard) {
  const events = []
  for (let i = 0; i < character.length; i++) {
    for (const flags of [4, 6]) {
      const event = keyEvent(0, flags)
      event.writeUInt16LE(character.charCodeAt(i), 10)
      events.push(event)
    }
  }
  guard()
  checkModifiers()
  send(events)
}

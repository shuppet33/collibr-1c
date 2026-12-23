const field = (id) => document.getElementById(id)
const rows = document.querySelector('tbody')
const original = Object.freeze(['Старая позиция 1', 'Старая позиция 2'])
let state = 'Поиск'
let accepted = 0

function display(message) {
  field('result').textContent = message
  document.title = 'Collibr • Тест • ' + message
}
function transition(next) {
  state = next
  display(state)
}
function appendRow(name, editable) {
  const row = rows.insertRow()
  row.insertCell().textContent = rows.rows.length
  const input = document.createElement('input')
  input.value = name
  input.readOnly = !editable
  if (rows.rows.length === 1) input.id = 'firstRow'
  row.insertCell().append(input)
}
function render(items) {
  rows.replaceChildren()
  for (const name of items) appendRow(name, false)
  rows.parentElement.parentElement.scrollTop = 0
}
function action(id, expected, next, update) {
  field(id).onclick = () => {
    if (state !== expected) return display('Текущий этап — ' + state)
    if (update && update() === false) return
    transition(next)
  }
}
field('client').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || state !== 'Поиск') return
  if (!event.target.value.trim()) return display('Введите клиента')
  transition('Поиск выполнен')
})
action('original', 'Поиск выполнен', 'Оригинал выбран', () => render(original))
action('copy', 'Оригинал выбран', 'Копия', () => render(original))
action('status', 'Копия', 'Выбор статуса')
action('sold', 'Выбор статуса', 'Реализовано', () => {
  field('status').textContent = 'Готово'
})
action('goods', 'Реализовано', 'Товары', () => {
  if (field('comment').value) {
    display('Очистите комментарий')
    return false
  }
})
rows.addEventListener('keydown', (event) => {
  if (state === 'Товары' && event.ctrlKey && event.code === 'KeyA') {
    event.preventDefault()
    rows.classList.add('selected')
    transition('Выделено')
  }
  if (state === 'Выделено' && event.key === 'Delete') {
    event.preventDefault()
    rows.classList.remove('selected')
    render([])
    transition('Добавление')
  }
})
action('add', 'Добавление', 'Добавление', () => appendRow('', true))

rows.addEventListener('focusin', (event) => {
  if (state !== 'Добавление' && state !== 'Ввод') return
  if (
    !event.target.readOnly &&
    !event.target.value &&
    accepted === rows.rows.length - 1 &&
    event.target.closest('tr').sectionRowIndex === accepted
  ) {
    transition('Последняя строка пуста')
  }
})
rows.addEventListener('input', () => {
  if (state === 'Последняя строка пуста') transition('Ввод')
})
rows.addEventListener('keydown', (event) => {
  if (!['Enter', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  const input = event.target
  const index = input.closest('tr').sectionRowIndex
  if (event.key === 'ArrowDown') {
    if (!input.readOnly && index === accepted && !input.value && index + 1 < rows.rows.length) {
      input.readOnly = true
      accepted++
      transition('Ввод')
    }
    if (state === 'Ввод' && index + 1 === accepted) rows.rows[accepted].querySelector('input').focus()
    return
  }
  if (input.readOnly || index !== accepted || !input.value.trim()) return
  input.readOnly = true
  accepted++
  if (accepted === rows.rows.length) return transition('Заполнено')
  transition('Ввод')
})
document.addEventListener('keydown', (event) => {
  if (event.ctrlKey && event.code === 'KeyS') {
    event.preventDefault()
    if (state === 'Заполнено' || state === 'Последняя строка пуста') {
      for (const input of rows.querySelectorAll('input')) input.readOnly = true
      transition('Сохранено')
    }
  }
  if (event.key === 'Escape' && state === 'Сохранено') {
    field('document').hidden = true
    transition('Закрыто')
  }
})
function reset() {
  field('document').hidden = false
  accepted = 0
  field('client').value = ''
  field('comment').value = 'Старый текст'
  field('status').textContent = 'Статус'
  rows.classList.remove('selected')
  render([''])
  transition('Поиск')
}
field('reset').onclick = reset
reset()

import { atom, getDefaultStore } from 'jotai'

export const stateAtom = atom(null)
export const tabAtom = atom('Быстрый запуск')
export const textAtom = atom('')
export const editingRowAtom = atom(false)
export const ruleDraftAtom = atom(null)
export const alertAtom = atom('')
const store = getDefaultStore()

export function connect() {
  function receive(state) {
    const previous = store.get(stateAtom)
    if (!previous && !state.data.profiles.length) store.set(tabAtom, 'Калибровка')
    if (
      state.state === 'error' &&
      (previous?.state !== 'error' ||
        previous.message !== state.message ||
        previous.log[0] !== state.log[0])
    )
      store.set(alertAtom, state.message)
    if (state.errorNotice) store.set(alertAtom, state.errorNotice)
    if (state.quickStarted) store.set(tabAtom, 'Быстрый запуск')
    if (state.state === 'parsing') {
      store.set(ruleDraftAtom, null)
      store.set(editingRowAtom, false)
      store.set(tabAtom, 'Обработка заявки')
      store.set(alertAtom, '')
    }
    if (state.order && previous?.order?.source !== state.order.source)
      store.set(textAtom, state.order.source)
    store.set(stateAtom, state)
  }
  const dispose = window.collibr.subscribe(receive)
  window.addEventListener('pagehide', dispose, { once: true })
  window.collibr
    .snapshot()
    .then(receive)
    .catch((error) => store.set(alertAtom, error.message))
}
export async function command(name, value) {
  store.set(alertAtom, '')
  try {
    const response = await window.collibr[name](value)
    if (response?.error) throw new Error(response.error)
    return true
  } catch (error) {
    store.set(alertAtom, error.message)
    return false
  }
}
export function start(preview = false) {
  const { data, order } = store.get(stateAtom)
  const repeat = Boolean(order?.duplicate)
  if (!preview && repeat && data.settings.mode !== 'dry') {
    const warning =
      'Заявка уже запускалась. Сделанное не отменяется. Проверьте, нет ли сохранённой или незавершённой копии. Верните окно к поиску клиента и выберите оригинал заново. Начать с первого шага?'
    if (!window.confirm(warning)) return
  }
  const real = data.settings.mode === 'real'
  if (
    !preview &&
    real &&
    !window.confirm(
      'Включено управление 1С. Подтвердите работу в тестовой базе. Статус и сохранение могут провести документ.',
    )
  )
    return
  return command('start', { preview, real, repeat })
}

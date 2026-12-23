import { useAtom, useAtomValue } from 'jotai'
import { stateAtom, alertAtom, tabAtom, command } from './store'
import { Home } from './home'
import { Calibration } from './calibration'
import { Catalog } from './catalog'
import { Settings } from './settings'

const tabs = ['Обработка заявки', 'Калибровка', 'Справочник товаров', 'Справочник клиентов', 'Настройки']
const modes = { test: 'Тестовое окно', dry: 'Пробный план', real: 'Ввод в 1С' }
const states = {
  idle: 'Ожидание',
  running: 'Выполнение',
  paused: 'Пауза',
  waitingForDocument: 'Ожидание копии',
  waitingForConfirmation: 'Подтверждение',
  calibrating: 'Калибровка',
  parsing: 'Разбор',
  matching: 'Поиск',
  waitingForProduct: 'Уточнение',
  completed: 'Завершено',
  error: 'Ошибка',
  cancelled: 'Отменено',
}

export function App() {
  const state = useAtomValue(stateAtom)
  const error = useAtomValue(alertAtom)
  const [tab, setTab] = useAtom(tabAtom)
  if (!state) return <p>{error || 'Загрузка…'}</p>
  const { data, busy, conflicts } = state
  const active = data.profiles.find((p) => p.id === data.settings.active)
  return (
    <>
      <nav>
        {tabs.map((name) => (
          <button key={name} disabled={tab === name} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </nav>
      <p>
        <b>{modes[data.settings.mode]}</b> · {active?.name || 'Нет профиля'} ·{' '}
        {state.target?.title || 'Окно не выбрано'}
      </p>
      <section>
        {state.gate === 'exit' && (
          <button onClick={() => command('confirmExit')}>Документ проверен — выйти (Esc)</button>
        )}
        {state.gate === 'copy' && <b>В окне копии нажмите {data.settings.shortcuts.resume}. </b>}
        {!state.recording && state.gate !== 'exit' && state.gate !== 'copy' && (
          <button disabled={!busy} onClick={() => command('resume')}>
            {(state.gate === 'save' && 'Подтвердить сохранение (Ctrl+S)') || 'Продолжить / подтвердить'}
          </button>
        )}
        <button disabled={state.state !== 'running'} onClick={() => command('pause')}>
          Пауза
        </button>
        <button className="stop" onClick={() => command('stop')}>
          Аварийный стоп (F9)
        </button>
        <b>{states[state.state]}</b> — {state.message}
      </section>
      {busy && state.current && <p>Шаг {state.current}</p>}
      {conflicts.length > 0 && (
        <p className="warning">
          Не зарегистрированы {conflicts.join(', ')}. Для остановки используйте F9.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {tab === tabs[0] && <Home />}
      {tab === tabs[1] && <Calibration />}
      {tab === tabs[2] && <Catalog key="products" kind="products" />}
      {tab === tabs[3] && <Catalog key="clients" kind="clients" />}
      {tab === tabs[4] && <Settings />}
    </>
  )
}

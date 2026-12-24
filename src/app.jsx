import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { stateAtom, alertAtom, tabAtom, command } from './store'
import { Home } from './home'
import { Calibration } from './calibration'
import { Database } from './database'
import { Settings } from './settings'

import styles from './app.module.css'

const help = {
  'Быстрый запуск':
    'Выберите окно и профиль в «Калибровке». Скопируйте одну заявку и нажмите сочетание клавиш, указанное ниже. После первого подтверждения следующие заявки запускаются без просмотра.',
  'Обработка заявки':
    'Нажмите «Из буфера» или вставьте текст и нажмите «Разобрать». Уточните позиции, добавьте правила и проверьте план. Кнопка «Запустить обработку» начнёт ввод в выбранном режиме.',
  Калибровка:
    'Здесь программа запоминает, куда нажимать. Выберите окно, создайте профиль и запишите точки по порядку. Проверьте каждую кнопкой «Навести». Для тренировки используйте тестовую форму.',
  'База данных':
    'Выберите товары или клиентов. Найдите запись, нажмите «Изменить» и добавьте варианты названия через точку с запятой. Сохраните изменения. В «Несовпадениях» привяжите названия из MAX к товарам из выгрузки 1С.',
  Настройки:
    'Выберите режим, задержки и сочетания клавиш, затем нажмите «Сохранить настройки». Для проверки без кликов выберите «Только план без ввода».',
}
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

function Status({ state }) {
  const { data, busy, conflicts } = state
  const active = data.profiles.find((p) => p.id === data.settings.active)
  return (
    <header className={styles.status}>
      <div className={styles.context}>
        <b>{modes[data.settings.mode]}</b> · {active?.name || 'Нет профиля'} ·{' '}
        {state.target?.title || 'Окно не выбрано'}
      </div>
      <div className={styles.actions}>
        <div>
          {state.state !== 'idle' && <strong>{states[state.state]} · </strong>}
          {state.message}
        </div>
        {busy && (
          <>
            {state.gate === 'exit' && (
              <button onClick={() => command('confirmExit')}>Документ проверен — выйти (Esc)</button>
            )}
            {state.gate === 'copy' && <b>В окне копии нажмите {data.settings.shortcuts.resume}. </b>}
            {!state.recording && state.gate !== 'exit' && state.gate !== 'copy' && (
              <button onClick={() => command('resume')}>
                {(state.gate === 'save' && 'Подтвердить сохранение (Ctrl+S)') ||
                  'Продолжить / подтвердить'}
              </button>
            )}
            <button disabled={state.state !== 'running'} onClick={() => command('pause')}>
              Пауза
            </button>
            <button className={styles.stop} onClick={() => command('stop')}>
              Аварийный стоп (F9)
            </button>
          </>
        )}
      </div>
      {busy && state.current && <div>Шаг {state.current}</div>}
      {conflicts.length > 0 && (
        <div className={styles.warning}>
          Недоступные сочетания — {conflicts.join(', ')}. Для остановки используйте F9.
        </div>
      )}
    </header>
  )
}

function QuickStart({ state }) {
  const key = state.data.settings.shortcuts.read
  return (
    <fieldset disabled={state.busy} className={styles.quick}>
      <label>
        <input
          type="checkbox"
          checked={state.waiting}
          onChange={() => command('waiting', !state.waiting)}
        />
        Запускать заявку из буфера по <kbd>{key}</kbd>
      </label>
      <ol>
        <li>Скопируйте одну заявку вместе с кодом клиента.</li>
        <li>
          Нажмите <kbd>{key}</kbd> и подтвердите первый запуск.
        </li>
        <li>Следуйте подсказкам программы. Подтверждайте ввод только в открытой копии.</li>
      </ol>
      <p>Для проверки подбора, правок и правил откройте «Обработка заявки».</p>
    </fieldset>
  )
}

function Notice() {
  const [error, setError] = useAtom(alertAtom)
  if (!error) return null
  return (
    <aside role="alert" className={styles.notice}>
      <span>
        <b>Ошибка</b> — {error}
      </span>
      <button aria-label="Закрыть уведомление" onClick={() => setError('')}>
        ×
      </button>
    </aside>
  )
}

export function App() {
  const state = useAtomValue(stateAtom)
  const setError = useSetAtom(alertAtom)
  const [tab, setTab] = useAtom(tabAtom)
  if (!state)
    return (
      <div className={styles.app}>
        Загрузка…
        <Notice />
      </div>
    )
  return (
    <div className={styles.app}>
      <nav aria-label="Разделы">
        {Object.keys(help).map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </nav>
      <Status state={state} />
      <main key={tab} onInvalid={(event) => setError(event.target.validationMessage)}>
        <div className={styles.page}>
          <h1>{tab}</h1>
          <details className={styles.help}>
            <summary title="Как пользоваться" aria-label={'Как пользоваться — ' + tab}>
              !
            </summary>
            <p>{help[tab]}</p>
          </details>
          {tab === 'Быстрый запуск' && <QuickStart state={state} />}
          {tab === 'Обработка заявки' && <Home />}
          {tab === 'Калибровка' && <Calibration />}
          {tab === 'База данных' && <Database />}
          {tab === 'Настройки' && <Settings />}
        </div>
      </main>
      <Notice />
    </div>
  )
}

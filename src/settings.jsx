import styles from './app.module.css'
import { useState } from 'react'
import { useAtomValue, useSetAtom } from 'jotai'
import { alertAtom, stateAtom, command } from './store'
import { defaultScenario } from '../shared/scenario'

const labels = {
  read: 'Быстрый запуск',
  resume: 'Продолжение',
  pause: 'Пауза',
  stop: 'Аварийный стоп',
  cancel: 'Отмена',
}
const numeric = {
  delay: 'Пауза между шагами, мс (500–10 000)',
  timeout: 'Ожидание окна, мс',
  speed: 'Интервал символов, мс (0 — автоматически)',
}

function Scenario() {
  const { data } = useAtomValue(stateAtom)
  const [text, setText] = useState(() => JSON.stringify(data.scenarios, null, 2))
  const setError = useSetAtom(alertAtom)
  function save() {
    try {
      setError('')
      command('scenario', JSON.parse(text))
    } catch (error) {
      setError('Проверьте JSON сценария. ' + error.message)
    }
  }
  return (
    <details>
      <summary>Сценарий — редактируемый список JSON</summary>
      <p>
        Порядок обязательных действий защищён. Для дополнительного клика задайте point вида
        custom-search, затем запишите точку. Примеры в README.
      </p>
      <textarea rows="18" value={text} onChange={(event) => setText(event.target.value)} />
      <button onClick={save}>Применить сценарий</button>
      <button onClick={() => setText(JSON.stringify(defaultScenario, null, 2))}>
        Вставить исходный список
      </button>
    </details>
  )
}
export function Settings() {
  const { data, busy } = useAtomValue(stateAtom)
  const [settings, setSettings] = useState(data.settings)
  function change(key, value) {
    setSettings({ ...settings, [key]: value })
  }
  function shortcut(key, value) {
    change('shortcuts', { ...settings.shortcuts, [key]: value })
  }
  return (
    <fieldset className={styles.settings} disabled={busy}>
      <label>
        Режим{' '}
        <select value={settings.mode} onChange={(event) => change('mode', event.target.value)}>
          <option value="test">Тестовая форма</option>
          <option value="dry">Только план без ввода</option>
          <option value="real">Реальная 1С (только на копии базы)</option>
        </select>
      </label>
      <p>
        <label>
          <input
            type="checkbox"
            checked={settings.confirmSave}
            onChange={(event) => change('confirmSave', event.target.checked)}
          />
          Спрашивать перед Ctrl+S на тестовой форме. В 1С подтверждение обязательно. Выход по Esc всегда
          требует отдельной кнопки.
        </label>
      </p>
      {Object.entries(numeric).map(([key, name]) => (
        <p key={key}>
          <label>
            {name}{' '}
            <input
              type="number"
              value={settings[key]}
              onChange={(event) => change(key, Number(event.target.value))}
            />
          </label>
        </p>
      ))}
      <h4>Глобальные клавиши</h4>
      {Object.entries(labels).map(([key, name]) => (
        <p key={key}>
          <label>
            {name}{' '}
            <input
              value={settings.shortcuts[key]}
              onChange={(event) => shortcut(key, event.target.value)}
            />
          </label>
        </p>
      ))}
      <button className={styles.primary} onClick={() => command('settings', settings)}>
        Сохранить настройки
      </button>
      <Scenario />
    </fieldset>
  )
}

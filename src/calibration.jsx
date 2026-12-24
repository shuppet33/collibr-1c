import styles from './app.module.css'
import { useAtomValue } from 'jotai'
import { useState } from 'react'
import { stateAtom, command } from './store'
import { pointNames, pointsFor } from '../shared/scenario'

function Point({ id, point }) {
  const pair = id === 'status' || id === 'sold'
  return (
    <tr>
      <td>{pointNames[id] || id}</td>
      <td>
        {point && (
          <>
            {point.x}, {point.y} · {point.window.width}×{point.window.height} · {point.window.monitorDpi}{' '}
            DPI
          </>
        )}
      </td>
      <td>
        {point?.context} {point?.caption}
      </td>
      <td>
        <button onClick={() => command('record', id)}>
          {(pair && 'Записать обе точки') || 'Записать'}
        </button>
        <button disabled={!point} onClick={() => command('probe', id)}>
          Навести
        </button>
      </td>
    </tr>
  )
}
export function Calibration() {
  const { data, busy, windows, target } = useAtomValue(stateAtom)
  const [name, setName] = useState('')
  const profile = data.profiles.find((item) => item.id === data.settings.active)
  const points = pointsFor(data.scenarios)
  const next = points.find((id) => !profile?.points.some((item) => item.id === id))
  function remove() {
    if (window.confirm('Удалить профиль с точками?')) command('deleteProfile')
  }
  return (
    <fieldset disabled={busy}>
      <legend>Мастер калибровки</legend>
      <p>
        1. Откройте тестовую форму или выберите уже открытое окно 1С. Записывайте только в безопасной
        тестовой базе.
      </p>
      <button className={styles.primary} onClick={() => command('openTest')}>
        Открыть тестовую форму
      </button>
      <button onClick={() => command('windows')}>Обновить окна</button>
      <select
        value={target?.id || ''}
        onChange={(event) => command('target', Number(event.target.value))}
      >
        <option disabled value="">
          Выбрать окно
        </option>
        {windows.map((win) => (
          <option key={win.id} value={win.id}>
            {win.title} · {win.width}×{win.height} · {win.monitorDpi} DPI · #{win.id}
          </option>
        ))}
      </select>
      <p>2. Создайте или выберите профиль для этого окна.</p>
      <input
        placeholder="Название профиля"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <button disabled={!name.trim() || !target} onClick={() => command('createProfile', name)}>
        Создать
      </button>
      <select
        value={profile?.id || ''}
        onChange={(event) => command('selectProfile', event.target.value)}
      >
        <option disabled value="">
          Выбрать профиль
        </option>
        {data.profiles.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.name}
          </option>
        ))}
      </select>
      <button disabled={!profile} onClick={remove}>
        Удалить профиль
      </button>
      {profile && (
        <>
          <p>
            3. Записывайте точки одним кликом. F9 отменяет запись. «Навести» перемещает курсор без клика.
          </p>
          <p>
            <b>«Поле статуса» и «Реализовано» записываются вместе.</b> Нажмите «Записать обе точки»,
            щёлкните по стрелке статуса, наведите на «Реализовано» без клика и нажмите{' '}
            <b>{data.settings.shortcuts.resume}</b> прямо в открытом списке. Для проверки нажмите
            «Навести» у «Реализовано», сами откройте список и нажмите {data.settings.shortcuts.resume}.
          </p>
          {next && (
            <button disabled={!target} onClick={() => command('record', next)}>
              Следующий шаг —{' '}
              {(['status', 'sold'].includes(next) && 'Статус и «Реализовано»') ||
                pointNames[next] ||
                next}
            </button>
          )}
          {next === 'status' && !target?.test && (
            <p>
              Выберите строку и создайте копию вручную. Записывайте статус и остальные точки в копии.
            </p>
          )}
          {next === 'firstRow' && (
            <p>
              Щёлкните в первой строке под заголовком «Номенклатура». Убедитесь, что таблица прокручена к
              началу.
            </p>
          )}
          {!next && (
            <b>Все точки записаны. {target?.test && 'Сбросьте тестовую форму перед запуском.'}</b>
          )}
          <table>
            <thead>
              <tr>
                <th>Точка</th>
                <th>Смещение и окно</th>
                <th>Контекст</th>
                <th>Действие</th>
              </tr>
            </thead>
            <tbody>
              {points.map((id) => (
                <Point key={id} id={id} point={profile.points.find((point) => point.id === id)} />
              ))}
            </tbody>
          </table>
        </>
      )}
    </fieldset>
  )
}

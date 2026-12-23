import { useAtom, useAtomValue } from 'jotai'
import { useState } from 'react'
import { stateAtom, textAtom, command, start } from './store'
import { searchCatalog } from './search'
import {productLines} from '../shared/product-lines'
import {Stock,Replacement} from './replacement'

function Resolve({ row, index, list }) {
  const [query, setQuery] = useState('')
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [remember, setRemember] = useState(false)
  const options = searchCatalog(list, query, row.suggestions)
  function submit() {
    const choice = { index, remember }
    if (name.trim()) choice.name = name
    else choice.id = id
    command('resolve', choice)
  }
  return (
    <>
      <input
        placeholder="Поиск"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setId('')
        }}
      />
      <select value={id} onChange={(event) => setId(event.target.value)}>
        <option value="">Выберите запись</option>
        {options.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.name} {row.suggestions.includes(entry.id) && ' (вариант)'}
          </option>
        ))}
      </select>
      <input
        placeholder="Или новое имя в 1С"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <label>
        <input
          type="checkbox"
          checked={remember}
          onChange={(event) => setRemember(event.target.checked)}
        />
        Запомнить
      </label>
      <button disabled={!id && !name.trim()} onClick={submit}>
        Применить
      </button>
    </>
  )
}
function Position({ row, index,line }) {
  const { data } = useAtomValue(stateAtom)
  let list = data.products
  if (!index) list = data.clients
  const entry = list.find((item) => item.id === row.id)
  return (
    <tr>
      <td>{index || 'Клиент'}</td>
      <td>{row.raw}</td>
      <td>{index>0 && entry && <Stock product={entry}/>}</td>
      <td>{line?.status || row.status}</td>
      <td>
        {!entry && <Resolve row={row} index={index} list={list} />}
        {entry && !index && entry.name}
        {line?.name}
        {line?.empty && <b>Пустая строка</b>}
      </td>
      <td>{index>0 && entry?.inStock===false && <Replacement row={row} index={index} list={list}/>}</td>
    </tr>
  )
}
function History({ entries }) {
  return (
    <details>
      <summary>История ({entries.length})</summary>
      <table>
        <thead>
          <tr>
            <th>Когда</th>
            <th>Клиент</th>
            <th>Строк</th>
            <th>Режим</th>
            <th>Итог</th>
            <th>Последний шаг</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.date}>
              <td>{new Date(entry.date).toLocaleString()}</td>
              <td>{entry.client}</td>
              <td>{entry.count}</td>
              <td>{entry.mode}</td>
              <td>
                {entry.result} {entry.error}
              </td>
              <td>{entry.last}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}
export function Home() {
  const [text, setText] = useAtom(textAtom)
  const { busy, order, data, waiting, log, preview } = useAtomValue(stateAtom)
  const parsed = order && order.source === text
  const ready = parsed && order.rows.every((row) => row.id)
  const lines=productLines(order?.rows.slice(1) || [],data.products)
  return (
    <>
      <fieldset disabled={busy}>
        <label>
          <input type="checkbox" checked={waiting} onChange={() => command('waiting', !waiting)} />
          Ожидать заявку по {data.settings.shortcuts.read}
        </label>
        <textarea
          rows="5"
          placeholder={'Клиент ШЕР\nКурага\nЛук красный'}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button onClick={() => command('parse', text)}>Разобрать</button>
        <button disabled={!waiting} onClick={() => command('read')}>
          Из буфера
        </button>
        <button disabled={!ready} onClick={() => start(true)}>
          Показать план
        </button>
        <button disabled={!ready} onClick={() => start()}>
          {(order?.duplicate && 'Запустить заново') || 'Запустить обработку'}
        </button>
        {parsed && (
          <>
            {order.duplicate && (
              <p role="alert">
                Перед повтором проверьте копию и вернитесь к поиску. На тестовой форме нажмите «Сбросить
                форму».
              </p>
            )}
            <p>
              Товаров — {order.rows.length - 1} {order.duplicate && <b>Заявка уже встречалась</b>}
            </p>
            <p>Склад сохраняется для всех заявок. Разовая замена доступна только для отсутствующего товара.</p>
            <table>
              <thead>
                <tr>
                  <th>№</th>
                  <th>В заявке</th>
                  <th>Склад</th>
                  <th>Статус</th>
                  <th>В 1С</th>
                  <th>Разовая замена</th>
                </tr>
              </thead>
              <tbody>
                {order.rows.map((row, index) => (
                  <Position key={index + row.raw} row={row} index={index} line={lines[index-1]}/>
                ))}
              </tbody>
            </table>
          </>
        )}
      </fieldset>
      {preview.length > 0 && <pre>{preview.join('\n')}</pre>}
      <b>Журнал событий</b>
      <pre>{log.join('\n')}</pre>
      <History entries={data.history} />
    </>
  )
}

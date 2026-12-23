import { useAtom, useAtomValue } from 'jotai'
import { Resolve } from './resolve'
import { stateAtom, textAtom, command, start } from './store'
import { ProductName } from './product-name'
import { productLines } from '../shared/product-lines'
import { Stock, Replacement } from './replacement'

function Position({ row, index, line }) {
  const { data } = useAtomValue(stateAtom)
  let list = data.products
  if (!index) list = data.clients
  const entry = list.find((item) => item.id === row.id)
  return (
    <tr>
      <td>{index || 'Клиент'}</td>
      <td>{row.raw}</td>
      <td>{index > 0 && entry && <Stock product={entry} />}</td>
      <td className={((!entry || line?.missingId) && 'warning') || ''}>{line?.status || row.status}</td>
      <td>
        {!entry && <Resolve row={row} index={index} list={list} />}
        {entry && !index && entry.name}
        {line?.name}
        {line?.missingId && <ProductName id={line.missingId} />}
        {line?.empty && <b>Пустая строка</b>}
      </td>
      <td>
        {index > 0 && entry?.inStock === false && <Replacement row={row} index={index} list={list} />}
      </td>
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
  const lines = productLines(order?.rows.slice(1) || [], data.products)
  const ready = parsed && order.rows[0].id && lines.every((line) => line.name || line.empty)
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
            <p>
              Склад сохраняется для всех заявок. Разовая замена доступна только для отсутствующего
              товара.
            </p>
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
                  <Position key={index + row.raw} row={row} index={index} line={lines[index - 1]} />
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

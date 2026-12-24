import styles from './app.module.css'
import { useAtom, useAtomValue } from 'jotai'
import { Resolve } from './resolve'
import { stateAtom, textAtom, command, start, editingRowAtom, ruleDraftAtom } from './store'
import { Rules, RuleButton } from './rules'
import { ProductChoice } from './product-choice'
import { ProductName } from './product-name'
import { productLines } from '../shared/product-lines'
import { Stock, Replacement } from './replacement'

function Position({ row, index, line, editing, setEditing }) {
  const { data, busy } = useAtomValue(stateAtom)
  let list = data.products
  if (!index) list = data.clients
  const entry = list.find((item) => item.id === row.id)
  return (
    <tr>
      <td>{index || 'Клиент'}</td>
      <td>{row.source || row.raw}</td>
      <td>{index > 0 && entry && <Stock product={entry} />}</td>
      <td className={((!entry || line?.missingId || row.percent < 90) && styles.warning) || ''}>
        {line?.status || row.status}
        {row.percent && (
          <strong title="Сходство текста с названием или группой"> · {row.percent}%</strong>
        )}
        {index > 0 && (entry || row.emptyGroup) && (
          <>
            <button onClick={() => setEditing(!editing && index)}>
              {(editing && 'Отмена') || 'Изменить'}
            </button>
            {!editing && <RuleButton row={row} targetId={row.id} />}
          </>
        )}
      </td>
      <td>
        {((!entry && !row.emptyGroup) || editing) && (
          <Resolve row={row} index={index} list={list} done={() => setEditing(false)} />
        )}
        {entry && !index && entry.name}
        {!editing &&
          line?.name &&
          ((busy && line.name) || (
            <ProductChoice row={row} line={line} index={index} products={list} entry={entry} />
          ))}
        {!editing && line?.missingId && <ProductName id={line.missingId} />}
        {!editing && line?.empty && <b>Пустая строка</b>}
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
  const [editing, setEditing] = useAtom(editingRowAtom)
  const draft = useAtomValue(ruleDraftAtom)
  const [text, setText] = useAtom(textAtom)
  const { busy, order, data, waiting, log, preview } = useAtomValue(stateAtom)
  const parsed = order && order.source === text
  const lines = productLines(order?.rows.slice(1) || [], data.products)
  const ready =
    parsed && !draft && !editing && order.rows[0].id && lines.every((line) => line.name || line.empty)
  return (
    <>
      <fieldset disabled={busy}>
        <Rules />
        <label>
          <input type="checkbox" checked={waiting} onChange={() => command('waiting', !waiting)} />
          Быстрый запуск по {data.settings.shortcuts.read} без просмотра
        </label>
        <textarea
          rows="5"
          placeholder={'Клиент ШЕР\nКурага\nЛук красный'}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button onClick={() => command('parse', text)}>Разобрать</button>
        <button onClick={() => command('read')}>Из буфера</button>
        <button disabled={!ready} onClick={() => start(true)}>
          Показать план
        </button>
        <button className={styles.primary} disabled={!ready} onClick={() => start()}>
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
              Процент показывает сходство текста. Сверьте автоподбор, особенно сорт и фасовку. Изменения
              склада сохраняются для всех заявок.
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
                  <Position
                    key={index + ':' + (row.source || row.raw)}
                    row={row}
                    index={index}
                    line={lines[index - 1]}
                    editing={editing === index}
                    setEditing={setEditing}
                  />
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

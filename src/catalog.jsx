import { CatalogForm } from './catalog-form'
import { useAtomValue } from 'jotai'
import { useState } from 'react'
import { command, stateAtom } from './store'
import { searchCatalog, searchProducts, conflicts } from './search'
import { Stock } from './replacement'
import { ProductName } from './product-name'
import { displayName, clientKey, normalize } from '../shared/names'

export function Catalog({ kind }) {
  const { data, busy } = useAtomValue(stateAtom)
  const list = data[kind]
  const products = kind === 'products'
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  let toKey = clientKey
  if (products) toKey = normalize
  let visible
  let checked = list
  if (products) {
    visible = searchProducts(list, query)
    checked = list.filter((item) => item.name)
  } else visible = searchCatalog(list, query)
  const duplicates = conflicts(checked, toKey)
  function remove(entry) {
    if (!window.confirm('Удалить «' + displayName(entry) + '»?')) return
    setEditing(null)
    command('catalog', { key: kind, list: list.filter((item) => item.id !== entry.id) })
  }
  return (
    <fieldset disabled={busy}>
      {products && (
        <p>
          Перед запуском проверьте склад. Изменения в таблице сохраняются сразу для всех заявок. Замена
          действует только когда товара нет.
        </p>
      )}
      {products && (
        <p>
          <button onClick={() => command('transfer', { key: kind, action: 'names' })}>
            Загрузить названия из 1С
          </button>
          Excel (.xlsx, первый лист), CSV или TXT. Нужен столбец «Наименование» или список по одному
          названию на строку.
          <br />
          Названий 1С — {list.filter((entry) => entry.name).length}. Без названия —{' '}
          {list.filter((entry) => !entry.name).length}.
        </p>
      )}
      {editing && <CatalogForm kind={kind} list={list} editing={editing} setEditing={setEditing} />}
      <p>
        <input placeholder="Поиск" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button onClick={() => command('transfer', { key: kind, action: 'import' })}>
          Добавить из JSON
        </button>
        <button onClick={() => command('transfer', { key: kind, action: 'export' })}>
          Экспорт JSON
        </button>
      </p>
      {duplicates.length > 0 && <p role="alert">Конфликт имён — {duplicates.join(', ')}</p>}
      <table>
        <thead>
          <tr>
            <th>{(products && 'Точное название 1С') || 'Код клиента'}</th>
            <th>{(products && 'Названия в MAX') || 'Псевдонимы'}</th>
            {products && (
              <>
                <th>Склад</th>
                <th>Если нет на складе</th>
              </>
            )}
            <th>Действия</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((entry) => (
            <tr key={entry.id}>
              <td>{entry.name || <ProductName id={entry.id} />}</td>
              <td>{entry.aliases.join(', ')}</td>
              {products && (
                <>
                  <td>
                    <fieldset disabled={editing?.id === entry.id}>
                      <Stock product={entry} />
                    </fieldset>
                  </td>
                  <td>
                    {(entry.replacementId &&
                      displayName(list.find((item) => item.id === entry.replacementId))) ||
                      'Пустая строка'}
                  </td>
                </>
              )}
              <td>
                <button onClick={() => setEditing(entry)}>Изменить</button>
                <button onClick={() => remove(entry)}>Удалить</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </fieldset>
  )
}

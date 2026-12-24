import { CatalogForm } from './catalog-form'
import { useAtomValue } from 'jotai'
import styles from './app.module.css'
import { useMemo, useRef, useState } from 'react'
import { command, stateAtom } from './store'
import { searchCatalog, searchProducts, conflicts } from './search'
import { Stock } from './replacement'
import { Unmatched } from './unmatched'
import { displayName, clientKey, normalize } from '../shared/names'

export function Catalog({ kind }) {
  const { data, busy } = useAtomValue(stateAtom)
  const list = data[kind]
  const products = kind === 'products'
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [review, setReview] = useState(false)
  const origin = useRef(null)
  function edit(entry, button) {
    origin.current = button
    if (entry.id === editing?.id) {
      button.closest('fieldset').querySelector('form input[name=aliases]')?.focus()
      return
    }
    setEditing(entry)
  }
  function close() {
    const button = origin.current
    setEditing(null)
    requestAnimationFrame(() => {
      if (!button?.isConnected) return
      button.focus({ preventScroll: true })
      button.scrollIntoView({ block: 'center' })
    })
  }
  let toKey = clientKey
  if (products) toKey = normalize
  let visible
  const named = useMemo(() => list.filter((item) => item.name), [list])
  let checked = list
  if (products) {
    checked = named
    visible = searchProducts(checked, query)
  } else visible = searchCatalog(list, query)
  const duplicates = conflicts(checked, toKey)
  function remove(entry) {
    if (!window.confirm('Удалить «' + displayName(entry) + '»?')) return
    setEditing(null)
    command('catalog', { key: kind, list: list.filter((item) => item.id !== entry.id) })
  }
  const pending = list.filter((item) => !item.name)
  const tabs = products && (
    <div className={styles.subtabs} role="group" aria-label="Товары">
      <button aria-pressed={!review} onClick={() => setReview(false)}>
        Товары 1С ({checked.length})
      </button>
      <button aria-pressed={review} onClick={() => setReview(true)}>
        Несовпадения ({pending.length})
      </button>
    </div>
  )
  if (review)
    return (
      <>
        {tabs}
        <Unmatched pending={pending} products={checked} busy={busy} />
      </>
    )
  return (
    <>
      {tabs}
      <fieldset disabled={busy}>
        {products && (
          <p>
            Изменения на складе сразу действуют для всех заявок. Замена применяется, если товара нет.
          </p>
        )}
        {editing && <CatalogForm kind={kind} list={list} editing={editing} close={close} />}
        <p className={styles.toolbar}>
          <input
            type="search"
            aria-label="Поиск по справочнику"
            placeholder="Название или псевдоним"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {products && (
            <button
              title="Excel, CSV или TXT со столбцом «Наименование» или одним названием на строку"
              onClick={() => command('transfer', { key: kind, action: 'names' })}
            >
              Загрузить названия из 1С
            </button>
          )}
          <button onClick={() => command('transfer', { key: kind, action: 'import' })}>
            Добавить из JSON
          </button>
          <button onClick={() => command('transfer', { key: kind, action: 'export' })}>
            Экспорт JSON
          </button>
        </p>
        <p className={styles.context}>
          Показано {visible.length} из {checked.length}
        </p>
        {duplicates.length > 0 && <p role="alert">Конфликт имён — {duplicates.join(', ')}</p>}
        {!visible.length && <p>Записей не найдено</p>}
        <table className={(products && styles.products) || undefined}>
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
                <td>{entry.name}</td>
                <td data-label="Названия в MAX">{entry.aliases.join(', ')}</td>
                {products && (
                  <>
                    <td data-label="Склад">
                      <fieldset disabled={editing?.id === entry.id}>
                        <Stock product={entry} />
                      </fieldset>
                    </td>
                    <td data-label="Если нет на складе">
                      {(entry.replacementId &&
                        displayName(list.find((item) => item.id === entry.replacementId))) ||
                        <span className={styles.emptyReplacement}>Пустая строка</span>}
                    </td>
                  </>
                )}
                <td>
                  <button onClick={(event) => edit(entry, event.currentTarget)}>Изменить</button>
                  <button className={styles.remove} onClick={() => remove(entry)}>
                    Удалить
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </fieldset>
    </>
  )
}

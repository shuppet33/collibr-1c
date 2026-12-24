import { useState } from 'react'
import { normalize } from '../shared/names'
import { command } from './store'
import { ProductDropdown } from './product-dropdown'
import styles from './app.module.css'

function AliasPicker({ products, sourceId, alias, close }) {
  const [targetId, setTargetId] = useState('')
  const [saving, setSaving] = useState(false)
  async function remove() {
    if (
      saving ||
      !window.confirm(
        'Удалить «' +
          alias +
          '» из несовпадений? Если это общее название нескольких товаров 1С, без правила строка останется пустой.',
      )
    )
      return
    setSaving(true)
    if (await command('deleteUnmatched', { sourceId, alias })) return close()
    setSaving(false)
  }
  async function save(event) {
    event.preventDefault()
    if (!targetId || saving) return
    setSaving(true)
    const ok = await command('linkAlias', { sourceId, targetId, alias })
    if (ok) return close()
    setSaving(false)
  }
  return (
    <form className={styles.picker} onSubmit={save}>
      {products.length > 0 && (
        <ProductDropdown products={products} value={targetId} onChange={setTargetId} />
      )}
      <div>
        <button className={styles.primary} disabled={!targetId || saving}>
          Сохранить
        </button>
        <button type="button" onClick={close}>
          Отмена
        </button>
        <button type="button" className={styles.remove} disabled={saving} onClick={remove}>
          Удалить несовпадение
        </button>
      </div>
    </form>
  )
}

export function Unmatched({ pending, products, busy }) {
  const [selected, setSelected] = useState({})
  const [filter, setFilter] = useState('')
  const needle = normalize(filter)
  const rows = pending.filter((item) => item.aliases.some((alias) => normalize(alias).includes(needle)))
  if (!pending.length) return <p>Несовпадений нет.</p>
  return (
    <fieldset disabled={busy}>
      <p>
        Нажмите на название из MAX, выберите точный товар 1С и нажмите «Сохранить». Только выбранное
        название станет псевдонимом. Остальные варианты останутся в строке.
      </p>
      {!products.length && <p>Сначала загрузите названия из 1С на вкладке «Товары 1С».</p>}
      <input
        type="search"
        aria-label="Поиск по названиям MAX"
        placeholder="Найти название из MAX"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      {!rows.length && <p>Нет совпадений по запросу</p>}
      <table>
        <thead>
          <tr>
            <th>Название из MAX</th>
            <th>Точное название 1С</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, aliases }) => (
            <tr key={id}>
              <td>
                {aliases.map((alias) => (
                  <button
                    key={alias}
                    aria-pressed={selected.id === id && selected.alias === alias}
                    onClick={() => setSelected({ id, alias })}
                  >
                    {alias}
                  </button>
                ))}
              </td>
              <td>
                {selected.id === id && (
                  <AliasPicker
                    key={selected.alias}
                    products={products}
                    sourceId={id}
                    alias={selected.alias}
                    close={() => setSelected({})}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </fieldset>
  )
}

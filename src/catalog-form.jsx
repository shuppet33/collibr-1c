import { command } from './store'
import { displayName } from '../shared/names'

import styles from './app.module.css'

function reveal(form) {
  if (!form) return
  form.elements.namedItem('aliases').focus({ preventScroll: true })
  form.scrollIntoView({ block: 'start' })
}

export function CatalogForm({ kind, list, editing, close }) {
  const products = kind === 'products'
  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const aliases = fields
      .get('aliases')
      .split(';')
      .map((term) => term.trim())
      .filter(Boolean)
    const id = editing.id
    const name = fields.get('name').trim()
    const index = list.findIndex((entry) => entry.id === id)
    if (index < 0) return
    const item = { id, name, aliases }
    if (products) {
      item.inStock = fields.get('stock') === 'true'
      const replacementId = fields.get('replacement')
      if (replacementId) item.replacementId = replacementId
    }
    const updated = [...list]
    updated[index] = item
    if (await command('catalog', { key: kind, list: updated })) {
      close()
    }
  }

  return (
    <form className={styles.editor} key={editing.id} ref={reveal} onSubmit={submit}>
      <strong>Изменить запись · {displayName(editing)}</strong>
      <label>
        {(products && 'Название в 1С') || 'Код клиента'}
        <input
          required
          name="name"
          defaultValue={editing.name}
          placeholder={(products && 'Точное наименование в 1С') || 'Код для поиска в 1С'}
        />
      </label>
      <label>
        Псевдонимы через точку с запятой
        <input
          name="aliases"
          defaultValue={editing.aliases.join('; ')}
          placeholder="Псевдонимы через ;"
        />
      </label>
      {products && (
        <>
          <label>
            Склад
            <select
              name="stock"
              aria-label="Наличие товара"
              defaultValue={String(editing.inStock !== false)}
            >
              <option value="true">В наличии</option>
              <option value="false">Нет на складе</option>
            </select>
          </label>
          <label>
            Если нет на складе{' '}
            <select name="replacement" defaultValue={editing.replacementId || ''}>
              <option value="">Оставить пустую строку</option>
              {list
                .filter((item) => item.id !== editing.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {displayName(item)}
                  </option>
                ))}
            </select>
          </label>
        </>
      )}
      <div>
        <button className={styles.primary}>Сохранить</button>
        <button type="button" onClick={close}>
          Отмена
        </button>
      </div>
    </form>
  )
}

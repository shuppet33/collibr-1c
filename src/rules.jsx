import styles from './app.module.css'
import { useState } from 'react'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { command, stateAtom, editingRowAtom, ruleDraftAtom } from './store'
import { suggestGroup, groupScore } from '../shared/groups'
import { productKey } from '../shared/product-search'
import { searchProducts } from './search'

export function RuleButton({ row, targetId }) {
  const { data } = useAtomValue(stateAtom)
  const open = useSetAtom(ruleDraftAtom)
  function start() {
    const selected = data.products.find((item) => item.id === targetId)
    const group = row.group || suggestGroup(row.raw, data.products, selected?.name)
    open({ group, raw: row.raw, targetId: targetId || '', duration: 'today' })
  }
  return (
    <button type="button" onClick={start}>
      Правило для группы
    </button>
  )
}

function RuleForm({ draft, close }) {
  const { data, order } = useAtomValue(stateAtom)
  const [group, setGroup] = useState(draft.group)
  const [query, setQuery] = useState('')
  const [id, setId] = useState(draft.targetId)
  const [duration, setDuration] = useState(draft.duration)
  const setEditing = useSetAtom(editingRowAtom)
  const results = searchProducts(data.products, query || group).filter((item) => item.name)
  const target = data.products.find((item) => item.id === id)
  const options = new Set(results)
  if (target) options.add(target)
  const matches = order?.rows.slice(1).filter((row) => groupScore(row.raw, group, data.products)) || []
  const examples = data.products.filter(
    (item) => item.name && groupScore(item.name, group, data.products),
  )
  const applies = !draft.raw || groupScore(draft.raw, group, data.products) > 0
  const same = data.rules.find(
    (rule) =>
      productKey(rule.group) === productKey(group) &&
      Boolean(rule.day) === (duration === 'today') &&
      rule.id !== draft.id,
  )
  async function save(event) {
    event.preventDefault()
    if (await command('rule', { action: 'save', id: draft.id, group, targetId: id, duration })) {
      setEditing(false)
      close()
    }
  }
  return (
    <form className={styles.ruleForm} onSubmit={save}>
      <b>{(draft.raw && 'В заявке — ' + draft.raw) || 'Правило для группы товаров'}</b>
      <label>
        Группа{' '}
        <input
          name="group"
          autoFocus
          required
          maxLength={300}
          value={group}
          onChange={(e) => {
            setGroup(e.target.value)
            setId('')
            setQuery('')
          }}
          placeholder="Название без размера и сорта"
        />
      </label>
      <label>
        Срок{' '}
        <select name="duration" value={duration} onChange={(e) => setDuration(e.target.value)}>
          <option value="today">До конца дня</option>
          <option value="permanent">Пока не изменю</option>
        </select>
      </label>
      <label>
        Поиск в 1С{' '}
        <input
          value={query}
          placeholder={group || 'Введите название'}
          onChange={(e) => {
            setQuery(e.target.value)
            setId('')
          }}
        />
      </label>
      <label>
        Подставлять{' '}
        <select name="targetId" required value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Выберите товар в 1С</option>
          {[...options].map((item) => (
            <option key={item.id} value={item.id} disabled={item.inStock === false}>
              {item.name}
              {item.inStock === false && ' — нет на складе'}
            </option>
          ))}
        </select>
      </label>
      <div>
        Для всех клиентов, включая точные совпадения. Подходящих строк в заявке — {matches.length}.
        {matches.length > 0 && <div>{matches.map((row) => row.raw).join(' · ')}</div>}
        {examples.length > 0 && (
          <details>
            <summary>Названия 1С в группе ({examples.length})</summary>
            {examples.map((item) => item.name).join(' · ')}
          </details>
        )}
        {!applies && <div role="alert">Группа не подходит к исходной строке</div>}
        {same && (
          <div className={styles.warning}>
            Для этой группы и срока уже выбрано «
            {data.products.find((p) => p.id === same.targetId)?.name}».{' '}
            {(draft.id && 'Измените существующее правило.') || 'Сохранение заменит выбор.'}
          </div>
        )}
      </div>
      <div>
        <button
          disabled={!target?.name || !applies || target.inStock === false || Boolean(same && draft.id)}
        >
          Сохранить правило
        </button>
        <button type="button" onClick={close}>
          Отмена
        </button>
      </div>
    </form>
  )
}

export function Rules() {
  const { data } = useAtomValue(stateAtom)
  const [draft, open] = useAtom(ruleDraftAtom)
  const [visible, setVisible] = useState(false)
  const { products, rules } = data
  function edit(rule) {
    open({ ...rule, duration: (rule.day && 'today') || 'permanent' })
  }
  function remove(rule) {
    if (window.confirm('Удалить правило для группы «' + rule.group + '»?'))
      command('rule', { action: 'remove', id: rule.id })
  }
  return (
    <div className={styles.rules}>
      <button onClick={() => setVisible(!visible)}>Правила подстановки ({rules.length})</button>
      <button onClick={() => open({ group: '', targetId: '', duration: 'today' })}>Новое правило</button>
      {draft && (
        <RuleForm
          key={JSON.stringify(draft)}
          draft={draft}
          close={() => {
            open(null)
            setVisible(true)
          }}
        />
      )}
      {visible && (
        <>
          <p>
            Дневное правило действует до полуночи по времени компьютера. Затем снова работает постоянное
            правило той же группы или обычный поиск.
          </p>
          {!rules.length && <p>Нет действующих правил</p>}
          {rules.map((rule) => {
            const item = products.find((product) => product.id === rule.targetId)
            const paused =
              !rule.day &&
              rules.some((other) => other.day && productKey(other.group) === productKey(rule.group))
            return (
              <div key={rule.id}>
                <b>{rule.group}</b> → {item?.name || 'Товар не найден'} ·{' '}
                {(rule.day && 'До конца дня') || 'Пока не изменю'}
                {paused && ' (сегодня приостановлено)'} {item?.inStock === false && ' · Нет на складе'}
                <button onClick={() => edit(rule)}>Изменить</button>
                <button onClick={() => remove(rule)}>Удалить</button>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}

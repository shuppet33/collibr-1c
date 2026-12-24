import { useId, useRef, useState } from 'react'
import { filterProductNames } from './search'
import styles from './product-dropdown.module.css'

export function ProductDropdown({ products, value, onChange }) {
  const id = useId()
  const menu = useRef(null)
  const input = useRef(null)
  const list = useRef(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const selected = products.find((item) => item.id === value)
  const options = filterProductNames(products, query)

  function toggle(event) {
    if (event.newState !== 'open') return
    setQuery('')
    setActive(0)
    list.current.scrollTop = 0
    input.current.focus()
  }
  function search(event) {
    setQuery(event.target.value)
    setActive(0)
    list.current.scrollTop = 0
  }
  function choose(item) {
    if (!item || input.current.matches(':disabled')) return
    onChange(item.id)
    menu.current.hidePopover()
  }
  function navigate(event) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      choose(options[active])
      return
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    let next = active + 1
    if (event.key === 'ArrowUp') next = active - 1
    if (!options[next]) return
    setActive(next)
    list.current.children[next].scrollIntoView({ block: 'nearest' })
  }
  return (
    <>
      <button type="button" popoverTarget={id} className={styles.trigger} aria-haspopup="listbox">
        {selected?.name || 'Выберите товар 1С'}
      </button>
      <div
        popover="auto"
        ref={menu}
        id={id}
        onToggle={toggle}
        className={styles.menu}
        data-long={products.length > 6}
      >
        <input
          ref={input}
          role="combobox"
          aria-label="Поиск по наименованиям 1С"
          aria-expanded="true"
          aria-controls={id + '-list'}
          aria-autocomplete="list"
          aria-activedescendant={(options[active] && id + '-' + active) || undefined}
          placeholder="Поиск по наименованиям 1С"
          value={query}
          onChange={search}
          onKeyDown={navigate}
        />
        <div
          ref={list}
          className={styles.results}
          id={id + '-list'}
          role="listbox"
          aria-label="Товары 1С"
        >
          {options.map((item, index) => (
            <div
              key={item.id}
              id={id + '-' + index}
              role="option"
              aria-selected={value === item.id}
              data-active={active === index}
              onClick={() => choose(item)}
            >
              {item.name}
            </div>
          ))}
        </div>
        {!options.length && <div role="status">Ничего не найдено</div>}
      </div>
    </>
  )
}

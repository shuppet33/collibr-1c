import { useState } from 'react'
import { Catalog } from './catalog'
import styles from './app.module.css'

export function Database() {
  const [kind, setKind] = useState('products')
  return (
    <>
      <div className={styles.switcher} role="group" aria-label="Справочник">
        <button aria-pressed={kind === 'products'} onClick={() => setKind('products')}>
          Товары
        </button>
        <button aria-pressed={kind === 'clients'} onClick={() => setKind('clients')}>
          Клиенты
        </button>
      </div>
      <Catalog key={kind} kind={kind} />
    </>
  )
}

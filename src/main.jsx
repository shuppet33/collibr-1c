import { createRoot } from 'react-dom/client'
import { connect } from './store'
import { App } from './app'
import './style.css'

connect()
createRoot(document.getElementById('root')).render(<App />)

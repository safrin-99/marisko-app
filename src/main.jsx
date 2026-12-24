import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css' // <-- INI BARIS SAKTI YANG MEMUNCULKAN DESAIN!
import { pasangAnimasiKeluar } from './lib/animasiKeluar'

pasangAnimasiKeluar()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
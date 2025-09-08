import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import PlayableChess from './chess.tsx'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PlayableChess />
  </React.StrictMode>,
)

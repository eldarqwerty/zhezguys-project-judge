import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/golos-text/400.css'
import '@fontsource/golos-text/500.css'
import '@fontsource/golos-text/600.css'
import '@fontsource/golos-text/700.css'
import '@fontsource/fira-sans-extra-condensed/600.css'
import '@fontsource/fira-sans-extra-condensed/800.css'
import './index.css'
import { App } from './App'

// Links shared before clean URLs looked like …/#/forum. Turn them into …/forum.
if (window.location.hash.startsWith('#/')) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  window.history.replaceState(null, '', base + window.location.hash.slice(1) + window.location.search)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

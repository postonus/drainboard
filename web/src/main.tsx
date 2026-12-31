import './index.css'
import { createRoot } from 'react-dom/client'

import { App } from './app'
import { startTheme } from './lib/theme'

async function start() {
  if (import.meta.env.MODE === 'mock') {
    const { startMocks } = await import('./mocks/browser')
    await startMocks()
  }
  startTheme()
  const root = document.getElementById('root')
  if (root) createRoot(root).render(<App />)
}

void start()

import { useSyncExternalStore } from 'react'
import * as z from 'zod'

const KEY = 'drainboard-theme'
const themeSchema = z.enum(['light', 'dark', 'system']).catch('system')
export type Theme = z.infer<typeof themeSchema>

const system = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

const read = (): Theme => themeSchema.parse(localStorage.getItem(KEY))

function apply() {
  const theme = read()
  document.documentElement.classList.toggle(
    'dark',
    theme === 'dark' || (theme === 'system' && system.matches),
  )
  for (const notify of listeners) notify()
}

export function startTheme() {
  apply()
  system.addEventListener('change', apply)
  window.addEventListener('storage', apply)
}

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme)
  apply()
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export const useTheme = () => ({ theme: useSyncExternalStore(subscribe, read), setTheme })

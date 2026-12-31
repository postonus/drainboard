import { useHotkey } from '@tanstack/react-hotkeys'
import { useRef } from 'react'

export function useListKeys(options: { onRetry?: (key: string) => void } = {}) {
  const ref = useRef<HTMLDivElement>(null)

  const rows = () => [...(ref.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])]
  const current = () => rows().findIndex((row) => row === document.activeElement)

  const move = (step: 1 | -1) => {
    const all = rows()
    const index = current()
    const next = index === -1 ? 0 : Math.min(all.length - 1, Math.max(0, index + step))
    all[next]?.focus()
  }

  useHotkey('J', () => move(1))
  useHotkey('K', () => move(-1))
  useHotkey(
    'R',
    () => {
      const key = rows()[current()]?.dataset.row
      if (key) options.onRetry?.(key)
    },
    { enabled: options.onRetry !== undefined },
  )

  return ref
}

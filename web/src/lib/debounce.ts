import { useRef } from 'react'

export function useDebouncedCallback<T>(callback: (value: T) => void, wait: number) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  return (value: T) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => callback(value), wait)
  }
}

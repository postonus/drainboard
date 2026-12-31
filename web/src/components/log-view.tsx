import { useVirtualizer } from '@tanstack/react-virtual'
import { useRef } from 'react'

import { CopyButton } from '@/components/copy-button'

export function LogView({ lines }: { lines: string[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const rows = useVirtualizer({
    count: lines.length,
    getScrollElement: () => ref.current,
    estimateSize: () => 20,
    overscan: 12,
    initialRect: { width: 600, height: 320 },
  })
  return (
    <section className="bg-card overflow-hidden rounded-lg border">
      <header className="flex h-9 items-center justify-between border-b pr-1 pl-3">
        <h3 className="font-medium">Logs</h3>
        <CopyButton text={lines.join('\n')} what="logs" />
      </header>
      <div
        ref={ref}
        tabIndex={0}
        role="region"
        aria-label="Logs"
        className="max-h-80 overflow-auto py-2 font-mono text-xs"
      >
        <div className="relative" style={{ height: rows.getTotalSize() }}>
          {rows.getVirtualItems().map((row) => (
            <div
              key={row.key}
              ref={rows.measureElement}
              data-index={row.index}
              className="absolute inset-x-0 top-0 px-3 leading-5 [overflow-wrap:anywhere] whitespace-pre-wrap"
              style={{ transform: `translateY(${row.start}px)` }}
            >
              {lines[row.index]}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

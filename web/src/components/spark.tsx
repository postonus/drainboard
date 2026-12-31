import { formatExact } from '@/lib/format'
import { cn } from '@/lib/utils'

export function Spark({
  values,
  label,
  tone = 'flow',
}: {
  values: number[]
  label: string
  tone?: 'flow' | 'failure'
}) {
  const top = Math.max(...values, 1)
  const total = values.reduce((sum, value) => sum + value, 0)
  const width = values.length * 5 - 2
  return (
    <svg
      role="img"
      aria-label={`${label}: ${formatExact(total)}`}
      width={width}
      height={20}
      className={cn('block shrink-0', tone === 'failure' ? 'text-state-failed' : 'text-state-active')}
    >
      {values.map((value, index) => {
        const height = value === 0 ? 1 : Math.max(2, (value / top) * 20)
        return (
          <rect
            key={`${index}-${values.length}`}
            x={index * 5}
            y={20 - height}
            width={3}
            height={height}
            rx={1}
            className={value === 0 ? 'fill-input' : 'fill-current'}
          />
        )
      })}
    </svg>
  )
}

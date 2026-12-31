import type { Counts, State } from '@/lib/api'
import { formatCount, formatExact } from '@/lib/format'
import { LANE_ORDER, STATE } from '@/lib/states'
import { cn } from '@/lib/utils'

export function StateDot({ state, className }: { state: State; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-2 shrink-0 rounded-[2px]', className)}
      style={{ background: STATE[state].color }}
    />
  )
}

export function StateLabel({ state }: { state: State }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <StateDot state={state} />
      {STATE[state].label}
    </span>
  )
}

const present = (counts: Counts) => LANE_ORDER.filter((state) => counts[state] > 0)

export function Lane({ counts, className }: { counts: Counts; className?: string }) {
  const states = present(counts)
  const label =
    states.length === 0
      ? 'Empty'
      : states.map((state) => `${formatExact(counts[state])} ${STATE[state].label.toLowerCase()}`).join(', ')
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      className={cn('flex h-2.5 gap-0.5 overflow-hidden rounded-[3px] bg-muted', className)}
    >
      {states.map((state) => (
        <span
          key={state}
          className="min-w-1 transition-[flex-grow] duration-300 ease-out first:rounded-l-[3px] last:rounded-r-[3px]"
          style={{ flex: `${counts[state]} 1 0`, background: STATE[state].color }}
        />
      ))}
    </div>
  )
}

export function LaneLegend({ counts }: { counts: Counts }) {
  return (
    <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {present(counts).map((state) => (
        <li key={state} className="flex items-center gap-1.5">
          <StateDot state={state} />
          {STATE[state].label}
          <span className="num text-foreground font-medium">{formatCount(counts[state])}</span>
        </li>
      ))}
    </ul>
  )
}

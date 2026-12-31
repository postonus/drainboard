import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'

import { Empty, Loaded, Panel } from '@/components/page'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { metricsQuery, RANGES, type Metrics, type Range } from '@/lib/api'
import { formatCount, formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { ChartView } from './metrics-chart'

const MetricsChart = lazy(() =>
  import('./metrics-chart').then((module) => ({ default: module.MetricsChart })),
)

const VIEW_LABEL: Record<ChartView, string> = { throughput: 'Throughput', duration: 'Time', depth: 'Depth' }
export const CHART_VIEWS = ['throughput', 'duration', 'depth'] as const satisfies readonly ChartView[]

export function Picker<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <ToggleGroup
      aria-label={label}
      size="sm"
      spacing={0}
      variant="outline"
      value={[value]}
      onValueChange={(next) => {
        const picked = options.find((option) => option.value === next[0])
        if (picked) onChange(picked.value)
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="bg-card aria-pressed:bg-secondary"
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export const rangeOptions = RANGES.map((range) => ({ value: range, label: range }))
export const viewOptions = CHART_VIEWS.map((view) => ({ value: view, label: VIEW_LABEL[view] }))

function Totals({ totals }: { totals: Metrics['totals'] }) {
  const items = [
    { label: 'Completed', value: formatCount(totals.completed) },
    { label: 'Failed', value: formatCount(totals.failed), alarm: totals.failed > 0 },
    { label: 'Run time p95', value: formatDuration(totals.runP95) },
    { label: 'Wait time p95', value: formatDuration(totals.waitP95) },
  ]
  return (
    <dl className="bg-border grid grid-cols-2 gap-px border-b sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="bg-card flex flex-col gap-0.5 px-4 py-3">
          <dt className="text-muted-foreground text-xs">{item.label}</dt>
          <dd className={cn('num text-lg font-semibold tracking-tight', item.alarm && 'text-destructive')}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

const hasData = ({ points }: Metrics, view: ChartView) =>
  view === 'depth'
    ? points.length > 1
    : points.length > 1 && points.some((point) => point.completed + point.failed > 0)

export function MetricsPanel({
  range,
  view,
  source,
  queue,
}: {
  range: Range
  view: ChartView
  source?: string
  queue?: string
}) {
  const query = useQuery(metricsQuery(range, source, queue))
  return (
    <Panel>
      <Loaded query={query}>
        {(metrics) => (
          <>
            <Totals totals={metrics.totals} />
            <div className="p-4">
              {!hasData(metrics, view) ? (
                <Empty title="No job ran in this time range" />
              ) : (
                <Suspense fallback={<Skeleton className="h-60" />}>
                  <MetricsChart metrics={metrics} view={view} />
                </Suspense>
              )}
            </div>
          </>
        )}
      </Loaded>
    </Panel>
  )
}

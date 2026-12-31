import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, type ReactNode } from 'react'

import { Loaded, Panel } from '@/components/page'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { metricsQuery, RANGES, type Metrics, type Range } from '@/lib/api'
import { axisTime, formatCount, formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { ChartView } from './metrics-chart'

const MetricsChart = lazy(() =>
  import('./metrics-chart').then((module) => ({ default: module.MetricsChart })),
)

const MetricCard = lazy(() => import('./metric-card').then((module) => ({ default: module.MetricCard })))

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
      spacing={0.5}
      className="bg-muted rounded-lg p-0.5"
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
          className="text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground dark:aria-pressed:bg-input h-6.5 rounded-md px-2.5 aria-pressed:shadow-xs"
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export const rangeOptions = RANGES.map((range) => ({ value: range, label: range }))
const viewOptions = CHART_VIEWS.map((view) => ({ value: view, label: VIEW_LABEL[view] }))

const share = (part: number, whole: number) =>
  whole === 0 ? 'none ran' : `${((part / whole) * 100).toFixed(1)}% of jobs`

function finishedSteps({ points, stepMs }: Metrics) {
  const last = points.at(-1)
  return last && last.at + stepMs > Date.now() ? points.slice(0, -1) : points
}

function Headlines({ metrics, points }: { metrics: Metrics; points: Metrics['points'] }) {
  const { completed, failed, runP95, waitP95 } = metrics.totals
  const minutes = (metrics.points.length * metrics.stepMs) / 60_000
  const time = axisTime(points)
  const series = (key: 'completed' | 'failed' | 'runP95' | 'waitP95') =>
    points.flatMap((point) => {
      const value = point[key]
      return value === null ? [] : [{ at: point.at, value }]
    })
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <MetricCard
        label="Completed"
        value={formatCount(completed)}
        note={`${formatCount(Math.round(completed / Math.max(minutes, 1)))} a minute`}
        color="var(--state-completed)"
        points={series('completed')}
        format={formatCount}
        time={time}
      />
      <MetricCard
        label="Failed"
        value={formatCount(failed)}
        note={share(failed, completed + failed)}
        color="var(--state-failed)"
        alarm={failed > 0}
        points={series('failed')}
        format={formatCount}
        time={time}
      />
      <MetricCard
        label="Run time"
        value={formatDuration(runP95)}
        note="p95"
        color="var(--chart-3)"
        points={series('runP95')}
        format={formatDuration}
        time={time}
      />
      <MetricCard
        label="Wait time"
        value={formatDuration(waitP95)}
        note="p95"
        color="var(--chart-5)"
        points={series('waitP95')}
        format={formatDuration}
        time={time}
      />
    </div>
  )
}

export function MetricsPanel({
  range,
  view,
  onView,
  source,
  queue,
  aside,
}: {
  range: Range
  view: ChartView
  onView: (view: ChartView) => void
  source?: string
  queue?: string
  aside?: ReactNode
}) {
  const query = useQuery(metricsQuery(range, source, queue))
  return (
    <Loaded query={query}>
      {(metrics) => {
        const points = finishedSteps(metrics)
        return (
          <Suspense fallback={<Skeleton className="h-120 rounded-xl" />}>
            <div className="flex flex-col gap-3">
              <Headlines metrics={metrics} points={points} />
              <div className={cn('grid gap-3', aside && 'xl:grid-cols-[minmax(0,1fr)_20rem]')}>
                <Panel className="relative p-4">
                  <div className="mb-3 flex sm:absolute sm:top-3 sm:right-3 sm:mb-0">
                    <Picker label="Chart" options={viewOptions} value={view} onChange={onView} />
                  </div>
                  <MetricsChart points={points} view={view} />
                </Panel>
                {aside}
              </div>
            </div>
          </Suspense>
        )
      }}
    </Loaded>
  )
}

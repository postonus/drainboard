import { Area, AreaChart } from '@/components/charts/area-chart'
import { Grid } from '@/components/charts/grid'
import { ChartTooltip } from '@/components/charts/tooltip'
import { XAxis } from '@/components/charts/x-axis'
import { YAxis } from '@/components/charts/y-axis'
import { Empty } from '@/components/page'
import type { Metrics } from '@/lib/api'
import { axisTime, formatCount, formatDuration } from '@/lib/format'

export type ChartView = 'throughput' | 'duration' | 'depth'
type SeriesKey = 'completed' | 'failed' | 'runP95' | 'waitP95' | 'waiting' | 'active' | 'delayed'
type Series = { key: SeriesKey; label: string; color: string }

const VIEWS: Record<ChartView, { label: string; series: Series[]; format: (value: number) => string }> = {
  throughput: {
    label: 'Finished jobs',
    series: [
      { key: 'completed', label: 'Completed', color: 'var(--state-completed)' },
      { key: 'failed', label: 'Failed', color: 'var(--state-failed)' },
    ],
    format: formatCount,
  },
  duration: {
    label: 'Job time, slowest 5%',
    series: [
      { key: 'runP95', label: 'Run', color: 'var(--chart-3)' },
      { key: 'waitP95', label: 'Wait', color: 'var(--chart-5)' },
    ],
    format: formatDuration,
  },
  depth: {
    label: 'Jobs in the queue',
    series: [
      { key: 'active', label: 'Active', color: 'var(--state-active)' },
      { key: 'waiting', label: 'Waiting', color: 'var(--state-waiting)' },
      { key: 'delayed', label: 'Delayed', color: 'var(--state-delayed)' },
    ],
    format: formatCount,
  },
}

export function MetricsChart({ points, view }: { points: Metrics['points']; view: ChartView }) {
  const { label, series, format } = VIEWS[view]
  const time = axisTime(points)
  const labels = points.map((point) => time(point.at))
  const tick = (value: number) => (value === 0 ? '' : format(value))
  const names = Object.fromEntries(series.map((item) => [item.key, item.label]))
  const rows = (point: Record<string, unknown>) =>
    series.flatMap((item) => {
      const value = point[item.key]
      return typeof value === 'number' ? [{ label: item.label, value: format(value), color: item.color }] : []
    })

  if (points.length < 2 || !points.some((point) => series.some((item) => point[item.key]))) {
    return <Empty title="No job ran in this time range" />
  }
  return (
    <figure className="flex flex-col gap-3 [&_[data-slot=chart-table]]:-mt-1">
      <figcaption className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="text-foreground font-medium">{label}</span>
        {series.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </figcaption>
      <AreaChart
        key={view}
        accessibility={{ label, names, table: 'toggle' }}
        animationDuration={500}
        aspectRatio="auto"
        className="h-72 xl:h-[22.5rem]"
        data={points.map((point) => ({ ...point, date: new Date(point.at) }))}
        margin={{ top: 12, right: 8, bottom: 28, left: view === 'duration' ? 60 : 40 }}
        xDataKey="date"
      >
        <Grid horizontal />
        {series.map((item) => (
          <Area
            key={item.key}
            connectNulls
            dataKey={item.key}
            fill={item.color}
            fillOpacity={0.24}
            stroke={item.color}
            strokeWidth={2}
          />
        ))}
        <XAxis numTicks={6} labels={labels} />
        <YAxis numTicks={4} formatValue={tick} />
        <ChartTooltip rows={rows} dateLabels={labels} />
      </AreaChart>
    </figure>
  )
}

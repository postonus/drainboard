import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { BarXAxis } from '@/components/charts/bar-x-axis'
import { Grid } from '@/components/charts/grid'
import { Line } from '@/components/charts/line'
import { LineChart } from '@/components/charts/line-chart'
import { ChartTooltip } from '@/components/charts/tooltip'
import { XAxis } from '@/components/charts/x-axis'
import { YAxis } from '@/components/charts/y-axis'
import type { Metrics } from '@/lib/api'
import { formatCount, formatDuration } from '@/lib/format'

type Point = Metrics['points'][number]
export type ChartView = 'throughput' | 'duration' | 'depth'
type SeriesKey = 'completed' | 'failed' | 'runP95' | 'waitP95' | 'waiting' | 'active' | 'delayed'
type Series = { key: SeriesKey; label: string; color: string }

const VIEWS: Record<ChartView, { label: string; series: Series[]; format: (value: number) => string }> = {
  throughput: {
    label: 'Finished jobs',
    series: [
      { key: 'completed', label: 'Completed', color: 'var(--state-active)' },
      { key: 'failed', label: 'Failed', color: 'var(--state-failed)' },
    ],
    format: formatCount,
  },
  duration: {
    label: 'Job time, slowest 5%',
    series: [
      { key: 'runP95', label: 'Run', color: 'var(--chart-1)' },
      { key: 'waitP95', label: 'Wait', color: 'var(--chart-2)' },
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

const MAX_BARS = 60
const sum = (points: Point[], key: 'completed' | 'failed' | 'retried') =>
  points.reduce((total, point) => total + point[key], 0)

function merge(points: Point[]) {
  const size = Math.ceil(points.length / MAX_BARS)
  if (size <= 1) return points
  const merged: Point[] = []
  for (let start = 0; start < points.length; start += size) {
    const group = points.slice(start, start + size)
    const last = group.at(-1)
    const first = group[0]
    if (!first || !last) continue
    merged.push({
      ...last,
      at: first.at,
      completed: sum(group, 'completed'),
      failed: sum(group, 'failed'),
      retried: sum(group, 'retried'),
    })
  }
  return merged
}

function axisTime(span: number) {
  const options: Intl.DateTimeFormatOptions =
    span > 48 * 3_600_000
      ? { month: 'short', day: 'numeric' }
      : { hour: '2-digit', minute: '2-digit', hour12: false }
  const formatter = new Intl.DateTimeFormat('en', options)
  return (at: number) => formatter.format(at)
}

export function MetricsChart({ metrics, view }: { metrics: Metrics; view: ChartView }) {
  const { label, series, format } = VIEWS[view]
  const points = view === 'throughput' ? merge(metrics.points) : metrics.points
  const first = points[0]
  const last = points.at(-1)
  const time = axisTime(first && last ? last.at - first.at : 0)
  const labels = points.map((point) => time(point.at))
  const tick = (value: number) => (value === 0 ? '' : format(value))
  const names = Object.fromEntries(series.map((item) => [item.key, item.label]))
  const rows = (point: Record<string, unknown>) =>
    series.flatMap((item) => {
      const value = point[item.key]
      return typeof value === 'number' ? [{ label: item.label, value: format(value), color: item.color }] : []
    })
  const margin = { top: 12, right: 12, bottom: 28, left: view === 'duration' ? 64 : 44 }

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span>{label}</span>
        {series.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-[2px]" style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </figcaption>
      {view === 'throughput' ? (
        <BarChart
          accessibility={{ label, names, table: 'toggle' }}
          animationDuration={300}
          aspectRatio="auto"
          barGap={0.25}
          className="h-52"
          data={points.map((point) => ({ ...point, time: time(point.at) }))}
          margin={margin}
          stackGap={2}
          stacked
          xDataKey="time"
        >
          <Grid horizontal />
          {series.map((item) => (
            <Bar key={item.key} dataKey={item.key} fill={item.color} lineCap={2} />
          ))}
          <BarXAxis maxLabels={6} />
          <YAxis numTicks={4} formatValue={tick} />
          <ChartTooltip rows={rows} />
        </BarChart>
      ) : (
        <LineChart
          accessibility={{ label, names, table: 'toggle' }}
          animationDuration={300}
          aspectRatio="auto"
          className="h-52"
          data={points.map((point) => ({ ...point, date: new Date(point.at) }))}
          margin={margin}
          xDataKey="date"
        >
          <Grid horizontal />
          {series.map((item) => (
            <Line
              key={item.key}
              connectNulls
              dataKey={item.key}
              stroke={item.color}
              strokeWidth={2}
              fadeEdges={false}
            />
          ))}
          <XAxis numTicks={6} labels={labels} />
          <YAxis numTicks={4} formatValue={tick} />
          <ChartTooltip rows={rows} dateLabels={labels} />
        </LineChart>
      )}
    </figure>
  )
}

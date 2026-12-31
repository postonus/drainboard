import { HeatmapCells } from '@/components/charts/heatmap/heatmap-cells'
import { HeatmapChart } from '@/components/charts/heatmap/heatmap-chart'
import {
  HeatmapInteractionProvider,
  useHeatmap,
  useHeatmapInteraction,
} from '@/components/charts/heatmap/heatmap-context'
import { TooltipBox } from '@/components/charts/tooltip/tooltip-box'
import { TooltipContent } from '@/components/charts/tooltip/tooltip-content'
import type { ErrorGroup } from '@/lib/api'
import { formatExact } from '@/lib/format'

const HOUR = 3_600_000
const SHOWN = 7
const hourName = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

type Row = { queue: string; hours: number[] }

const sum = (hours: number[]) => hours.reduce((all, count) => all + count, 0)

function byQueue(groups: ErrorGroup[]): Row[] {
  const rows = new Map<string, number[]>()
  for (const { queue, spark } of groups) {
    const hours = rows.get(queue)
    rows.set(queue, hours ? hours.map((count, index) => count + (spark[index] ?? 0)) : [...spark])
  }
  return [...rows]
    .map(([queue, hours]) => ({ queue, hours }))
    .filter(({ hours }) => sum(hours) > 0)
    .sort((a, b) => sum(b.hours) - sum(a.hours))
    .slice(0, SHOWN)
}

function CellTooltip({ rows }: { rows: Row[] }) {
  const { containerRef, width, height } = useHeatmap()
  const { tooltipData } = useHeatmapInteraction()
  return (
    <TooltipBox
      containerHeight={height}
      containerRef={containerRef}
      containerWidth={width}
      visible={tooltipData !== null}
      x={tooltipData?.x ?? 0}
      y={tooltipData?.y ?? 0}
    >
      {tooltipData && (
        <TooltipContent
          rows={[{ color: 'var(--state-failed)', label: 'Failures', value: formatExact(tooltipData.count) }]}
          title={`${rows[tooltipData.row]?.queue}, from ${hourName.format(tooltipData.date)}`}
        />
      )}
    </TooltipBox>
  )
}

export function FailureHeatmap({ groups, at }: { groups: ErrorGroup[]; at: number }) {
  const rows = byQueue(groups)
  if (rows.length === 0) {
    return <p className="text-muted-foreground py-16 text-center">Nothing failed in the last 24 hours</p>
  }
  const hours = rows[0]?.hours.length ?? 0
  const top = Math.max(...rows.flatMap((row) => row.hours))
  const start = (hour: number) => new Date(at - (hours - hour) * HOUR)
  const shade = (count: number | null | undefined) => {
    if (!count) return 'var(--muted)'
    const strength = 14 + 86 * (count / top)
    return `color-mix(in oklab, var(--state-failed) ${strength.toFixed(0)}%, var(--card))`
  }
  const columns = Array.from({ length: hours }, (_, hour) => ({
    bin: hour,
    bins: rows.map((row, bin) => ({ bin, count: row.hours[hour] ?? 0, date: start(hour) })),
  }))

  return (
    <div className="flex h-88 flex-col gap-2">
      <div aria-hidden className="grid min-h-0 flex-1 grid-cols-[auto_1fr] gap-x-3">
        <ul className="grid auto-rows-fr text-xs">
          {rows.map((row) => (
            <li key={row.queue} className="flex max-w-28 items-center">
              <span className="truncate">{row.queue}</span>
            </li>
          ))}
        </ul>
        <HeatmapInteractionProvider>
          <HeatmapChart
            accessibility={false}
            className="h-full"
            colorScale={shade}
            data={columns}
            gap={3}
            layout="fill"
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            weekStartDay={0}
          >
            <HeatmapCells colorScale={shade} cornerRadius={4} />
            <CellTooltip rows={rows} />
          </HeatmapChart>
        </HeatmapInteractionProvider>
        <div className="text-muted-foreground col-start-2 flex justify-between pt-2 text-xs">
          {[0, hours / 2].map((hour) => (
            <span key={hour}>{hourName.format(start(hour))}</span>
          ))}
          <span>now</span>
        </div>
      </div>
      <div className="sr-only">
        <table>
          <caption>Failures by queue and hour, last 24 hours</caption>
          <tbody>
            {rows.map((row) => (
              <tr key={row.queue}>
                <th scope="row">{row.queue}</th>
                {row.hours.map((count, hour) => (
                  <td key={columns[hour]?.bin}>{`${hourName.format(start(hour))}: ${count}`}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

import {
  SankeyChart,
  SankeyLink,
  SankeyNode,
  SankeyTooltip,
  type SankeyTooltipProps,
} from '@/components/charts/sankey'
import { TooltipContent } from '@/components/charts/tooltip/tooltip-content'
import type { Queue } from '@/lib/api'
import { formatExact } from '@/lib/format'
import { backlog } from '@/lib/states'

const SHOWN = 7
const OUTCOMES = [
  { name: 'Completed', color: 'var(--chart-1)', count: (queue: Queue) => queue.recent.completed },
  { name: 'Failed', color: 'var(--state-failed)', count: (queue: Queue) => queue.recent.failed },
  {
    name: 'In the queue',
    color: 'var(--state-waiting)',
    count: (queue: Queue) => queue.counts.active + backlog(queue.counts),
  },
]
const total = (queue: Queue) => OUTCOMES.reduce((sum, { count }) => sum + count(queue), 0)

export function JobFlow({ queues }: { queues: Queue[] }) {
  const busy = queues.filter((queue) => total(queue) > 0).sort((a, b) => total(b) - total(a))
  const rest = busy.slice(SHOWN)
  const rows = [
    ...busy.slice(0, SHOWN).map((queue) => ({ name: queue.name, queues: [queue] })),
    ...(rest.length > 0 ? [{ name: `${rest.length} more`, queues: rest }] : []),
  ].map((row) => ({
    name: row.name,
    counts: OUTCOMES.map(({ count }) => row.queues.reduce((sum, queue) => sum + count(queue), 0)),
  }))
  if (rows.length === 0) return <p className="text-muted-foreground py-16 text-center">No job has run yet</p>

  const outcomes = OUTCOMES.map((outcome, index) => ({ ...outcome, index })).filter(({ index }) =>
    rows.some(({ counts }) => (counts[index] ?? 0) > 0),
  )
  const nodes = [
    ...rows.map(({ name }) => ({ name, category: 'source' as const })),
    ...outcomes.map(({ name }) => ({ name })),
  ]
  const links = rows.flatMap(({ counts }, source) =>
    outcomes.flatMap(({ index }, place) => {
      const value = counts[index] ?? 0
      return value > 0 ? [{ source, target: rows.length + place, value }] : []
    }),
  )
  const color = (index: number) => outcomes[index - rows.length]?.color ?? 'var(--chart-3)'
  const renderNode: SankeyTooltipProps['nodeContent'] = ({ node, index }) =>
    TooltipContent({
      title: node.name,
      rows: [{ color: color(index), label: 'Jobs', value: formatExact(node.value ?? 0) }],
    })

  return (
    <SankeyChart
      accessibility={{ label: 'Jobs from each queue by outcome', valueLabel: 'Jobs' }}
      animationDuration={1200}
      aspectRatio="auto"
      className="h-88"
      data={{ nodes, links }}
      margin={{ top: 12, right: 104, bottom: 12, left: 104 }}
      nodePadding={30}
      nodeWidth={10}
    >
      <SankeyLink getNodeColor={(_, index) => color(index)} strokeOpacity={0.4} />
      <SankeyNode getNodeColor={(_, index) => color(index)} lineCap={5} />
      <SankeyTooltip formatValue={formatExact} nodeContent={renderNode} />
    </SankeyChart>
  )
}

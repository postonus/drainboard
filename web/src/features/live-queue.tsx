import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { Grid } from '@/components/charts/grid'
import { LiveLine } from '@/components/charts/live-line'
import { LiveLineChart, type LiveLinePoint } from '@/components/charts/live-line-chart'
import { LiveYAxis } from '@/components/charts/live-y-axis'
import { queuesQuery } from '@/lib/api'
import { formatCount } from '@/lib/format'

const KEPT = 60
const WINDOW_SECONDS = 60

export function LiveQueue() {
  const { data = [], dataUpdatedAt } = useQuery(queuesQuery)
  const [trail, setTrail] = useState<LiveLinePoint[]>([])
  const value = data.reduce((sum, { counts }) => sum + counts.waiting + counts.active, 0)
  const time = dataUpdatedAt / 1000
  if (dataUpdatedAt > 0 && trail.at(-1)?.time !== time) {
    setTrail([...trail.slice(1 - KEPT), { time, value }])
  }
  return (
    <LiveLineChart
      accessibility={{ label: 'Jobs running or waiting, live', valueLabel: 'Jobs' }}
      data={trail}
      margin={{ top: 12, right: 44, bottom: 8, left: 28 }}
      style={{ height: 132 }}
      value={value}
      window={WINDOW_SECONDS}
    >
      <Grid horizontal />
      <LiveLine
        dataKey="value"
        formatValue={(jobs) => formatCount(Math.round(jobs))}
        stroke="var(--state-active)"
      />
      <LiveYAxis allowDecimals={false} formatValue={formatCount} />
    </LiveLineChart>
  )
}

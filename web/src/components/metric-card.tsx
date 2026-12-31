import { useState } from 'react'

import { AreaSparkline } from '@/components/charts/sparkline'
import { cn } from '@/lib/utils'

export type MetricPoint = { at: number; value: number }

export function MetricCard({
  label,
  value,
  note,
  color,
  alarm = false,
  points,
  format,
  time,
}: {
  label: string
  value: string
  note: string
  color: string
  alarm?: boolean
  points: MetricPoint[]
  format: (value: number) => string
  time: (at: number) => string
}) {
  const [hovered, setHovered] = useState<MetricPoint | null>(null)
  return (
    <div className="bg-card flex min-w-0 flex-col overflow-clip rounded-xl border shadow-xs">
      <dl className="flex flex-col gap-1 px-4 pt-3.5">
        <dt className="text-muted-foreground text-[0.8125rem] font-medium">{label}</dt>
        <dd className="flex flex-wrap items-baseline gap-x-2">
          <span
            className={cn(
              'num text-[1.625rem] leading-8 font-semibold tracking-tight',
              alarm && !hovered && 'text-destructive',
            )}
          >
            {hovered ? format(hovered.value) : value}
          </span>
          <span className="text-muted-foreground num text-xs whitespace-nowrap">
            {hovered ? `at ${time(hovered.at)}` : note}
          </span>
        </dd>
      </dl>
      <div className="mt-2 h-14">
        {points.length > 1 && (
          <AreaSparkline
            aria-label={`${label} over time`}
            animationDuration={500}
            color={color}
            crosshair="gradient"
            data={points}
            dataKey="value"
            fillOpacity={0.22}
            height={56}
            onHoverChange={(_, point) => setHovered(point)}
            padding={{ top: 4, right: 0, bottom: 0, left: 0 }}
            strokeWidth={1.75}
            yDomain={[0]}
          />
        )}
      </div>
    </div>
  )
}

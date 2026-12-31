import { BarSparkline } from '@/components/charts/sparkline'
import { formatExact } from '@/lib/format'

export function Spark({
  values,
  label,
  tone = 'flow',
}: {
  values: number[]
  label: string
  tone?: 'flow' | 'failure'
}) {
  const total = values.reduce((sum, value) => sum + value, 0)
  return (
    <BarSparkline
      aria-label={`${label}: ${formatExact(total)}`}
      animate={false}
      barGap={2}
      barRadius={1}
      className="shrink-0 border-b"
      color={tone === 'failure' ? 'var(--state-failed)' : 'var(--state-completed)'}
      data={values}
      dataKey={(value) => value}
      height={24}
      interactive={false}
      width={values.length * 5}
      yDomain={[0]}
    />
  )
}

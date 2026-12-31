import { Gauge } from '@/components/charts/gauge'

export function SuccessGauge({ completed, failed }: { completed: number; failed: number }) {
  const finished = completed + failed
  if (finished === 0) return <p className="text-muted-foreground py-10 text-center">No job has finished</p>
  const rate = completed / finished
  return (
    <Gauge
      accessibility={{ label: 'Jobs that succeeded' }}
      activeGradient={['var(--chart-3)', 'var(--chart-1)']}
      centerValue={rate}
      className="mx-auto w-full max-w-52"
      defaultLabel="succeeded"
      formatOptions={{ style: 'percent', maximumFractionDigits: 1 }}
      glow
      inactiveFill="var(--muted)"
      minWidth={160}
      totalNotches={44}
      useGradient
      value={rate * 100}
    />
  )
}

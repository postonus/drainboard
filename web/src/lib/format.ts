const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('en')
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'always', style: 'narrow' })
const absolute = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium' })

const SECOND = 1_000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export const formatCount = (value: number) => (value < 10_000 ? whole.format(value) : compact.format(value))
export const formatExact = (value: number) => whole.format(value)
export const formatDate = (ms: number) => absolute.format(ms)

export function formatDuration(ms: number | null) {
  if (ms === null) return 'No data'
  if (ms < SECOND) return `${Math.round(ms)} ms`
  if (ms < 10 * SECOND) return `${(ms / SECOND).toFixed(1)} s`
  if (ms < MINUTE) return `${Math.round(ms / SECOND)} s`
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min ${Math.round((ms % MINUTE) / SECOND)} s`
  if (ms < DAY) return `${Math.floor(ms / HOUR)} h ${Math.round((ms % HOUR) / MINUTE)} min`
  return `${Math.floor(ms / DAY)} d ${Math.round((ms % DAY) / HOUR)} h`
}

export function formatAgo(ms: number, now = Date.now()) {
  const delta = ms - now
  const size = Math.abs(delta)
  if (size < 5 * SECOND) return 'now'
  if (size < MINUTE) return relative.format(Math.round(delta / SECOND), 'second')
  if (size < HOUR) return relative.format(Math.round(delta / MINUTE), 'minute')
  if (size < DAY) return relative.format(Math.round(delta / HOUR), 'hour')
  return relative.format(Math.round(delta / DAY), 'day')
}

export function axisTime(points: readonly { at: number }[]) {
  const span = (points.at(-1)?.at ?? 0) - (points[0]?.at ?? 0)
  const formatter = new Intl.DateTimeFormat(
    'en',
    span > 2 * DAY
      ? { month: 'short', day: 'numeric' }
      : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  )
  return (at: number) => formatter.format(at)
}

export function formatEvery(ms: number) {
  if (ms % DAY === 0) return ms === DAY ? 'Every day' : `Every ${ms / DAY} days`
  if (ms % HOUR === 0) return ms === HOUR ? 'Every hour' : `Every ${ms / HOUR} hours`
  if (ms % MINUTE === 0) return ms === MINUTE ? 'Every minute' : `Every ${ms / MINUTE} minutes`
  return `Every ${ms / SECOND} seconds`
}

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatExact(count)} ${count === 1 ? one : many}`

export const toJson = (value: unknown) => JSON.stringify(value, null, 2) ?? ''

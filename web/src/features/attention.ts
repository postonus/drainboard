import type { Queue } from '@/lib/api'
import { formatCount, formatDuration } from '@/lib/format'

const STUCK_AFTER = 5 * 60_000
const FAILING_RATE = 0.05

export function attentionReason(queue: Queue, now = Date.now()): { rank: number; text: string } | null {
  const { completed, failed } = queue.recent
  const finished = completed + failed
  const rate = finished > 0 ? failed / finished : 0
  if (queue.paused && queue.counts.waiting > 0) {
    return { rank: 3, text: `Paused with ${formatCount(queue.counts.waiting)} waiting` }
  }
  if (queue.workers === 0 && queue.counts.waiting > 0) {
    return { rank: 3, text: `No workers connected, ${formatCount(queue.counts.waiting)} waiting` }
  }
  if (rate >= FAILING_RATE) {
    return { rank: 2 + rate, text: `${Math.round(rate * 100)}% failed in the last hour` }
  }
  const age = queue.oldestWaiting === null ? 0 : now - queue.oldestWaiting
  if (age > STUCK_AFTER) return { rank: 1, text: `Oldest job has waited ${formatDuration(age)}` }
  return null
}

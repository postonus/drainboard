import * as z from 'zod'

import type { Counts, State } from './api'

export const stateSchema = z.enum([
  'waiting',
  'active',
  'delayed',
  'retrying',
  'blocked',
  'completed',
  'failed',
  'cancelled',
])

export const STATE: Record<State, { label: string; color: string }> = {
  waiting: { label: 'Waiting', color: 'var(--state-waiting)' },
  active: { label: 'Active', color: 'var(--state-active)' },
  delayed: { label: 'Delayed', color: 'var(--state-delayed)' },
  retrying: { label: 'Retrying', color: 'var(--state-retrying)' },
  blocked: { label: 'Blocked', color: 'var(--state-blocked)' },
  completed: { label: 'Completed', color: 'var(--state-completed)' },
  failed: { label: 'Failed', color: 'var(--state-failed)' },
  cancelled: { label: 'Cancelled', color: 'var(--state-cancelled)' },
}

export const LANE_ORDER = ['active', 'waiting', 'delayed', 'retrying', 'blocked', 'failed'] as const
export const TAB_ORDER = [...LANE_ORDER, 'completed', 'cancelled'] as const

export const backlog = (counts: Counts) => counts.waiting + counts.delayed + counts.retrying + counts.blocked

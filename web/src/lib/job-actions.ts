import type { ActionType, State } from './api'

export type JobAction = Extract<ActionType, 'retry' | 'promote' | 'cancel' | 'remove' | 'edit'>

const ALLOWED: Record<JobAction, readonly State[]> = {
  retry: ['failed', 'cancelled'],
  promote: ['delayed', 'retrying'],
  edit: ['waiting', 'delayed', 'retrying', 'blocked', 'failed'],
  cancel: ['waiting', 'active', 'delayed', 'retrying', 'blocked'],
  remove: ['waiting', 'delayed', 'retrying', 'blocked', 'completed', 'failed', 'cancelled'],
}

export const JOB_ACTION_LABEL: Record<JobAction, string> = {
  retry: 'Retry',
  promote: 'Run now',
  edit: 'Edit payload',
  cancel: 'Cancel job',
  remove: 'Remove',
}

export const appliesTo = (action: JobAction, state: State) => ALLOWED[action].includes(state)

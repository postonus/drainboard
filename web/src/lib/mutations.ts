import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { api, unwrap, type Action, type ActionResult, type ActionType } from './api'
import { plural } from './format'

const PAST: Record<ActionType, string> = {
  retry: 'Retried',
  promote: 'Started',
  cancel: 'Cancelled',
  remove: 'Removed',
  edit: 'Saved',
  enqueue: 'Added',
  pause: 'Paused',
  resume: 'Resumed',
  retry_all: 'Retried',
  clean: 'Removed',
  remove_schedule: 'Removed',
}

export const refreshLive = (client: QueryClient) =>
  client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'me' })

export function announce(type: ActionType, queue: string, result: ActionResult) {
  const [first] = result.errors
  if (first) {
    const failed = `${plural(result.errors.length, 'job')} could not be changed`
    toast.error(result.affected > 0 ? `${PAST[type]} ${plural(result.affected, 'job')}. ${failed}` : failed, {
      description: first.message,
    })
    return
  }
  if (type === 'pause' || type === 'resume') toast.success(`${PAST[type]} ${queue}`)
  else if (type === 'remove_schedule') toast.success('Removed the schedule')
  else toast.success(`${PAST[type]} ${plural(result.affected, 'job')}`)
}

const runAction = (source: string, action: Action) =>
  unwrap(api.POST('/actions/{source}', { params: { path: { source } }, body: action }))

export function useRunAction(source: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (action: Action) => runAction(source, action),
    onSuccess: (result, action) => announce(action.type, action.queue, result),
    onError: (error) => toast.error(error.message),
    onSettled: () => refreshLive(client),
  })
}

export function useSavePayload(source: string, queue: string, id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ data, retry }: { data: unknown; retry: boolean }) => {
      const saved = await runAction(source, { type: 'edit', queue, ids: [id], data })
      if (!retry || saved.errors.length > 0) return { type: 'edit' as const, result: saved }
      return { type: 'retry' as const, result: await runAction(source, { type: 'retry', queue, ids: [id] }) }
    },
    onSuccess: ({ type, result }) => announce(type, queue, result),
    onError: (error) => toast.error(error.message),
    onSettled: () => refreshLive(client),
  })
}

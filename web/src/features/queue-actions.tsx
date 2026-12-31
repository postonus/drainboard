import { Add01Icon, MoreHorizontalIcon, PauseIcon, PlayIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useState } from 'react'

import { Confirm, type ConfirmRequest } from '@/components/confirm'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCan } from '@/lib/access'
import type { Queue } from '@/lib/api'
import { formatCount, plural } from '@/lib/format'
import { useRunAction } from '@/lib/mutations'
import { STATE } from '@/lib/states'

import { AddJob } from './add-job'

const CLEANABLE = ['completed', 'failed', 'cancelled'] as const

export function QueueActions({ queue }: { queue: Queue }) {
  const [adding, setAdding] = useState(false)
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null)
  const can = useCan(queue.source)
  const run = useRunAction(queue.source)
  const { counts, name } = queue
  const toggle = queue.paused ? 'resume' : 'pause'
  const cleanable = can('clean') ? CLEANABLE.filter((state) => counts[state] > 0) : []

  return (
    <>
      {can('retry_all') && counts.failed > 0 && (
        <Button
          variant="outline"
          disabled={run.isPending}
          onClick={() =>
            setConfirming({
              title: `Retry ${plural(counts.failed, 'failed job')}?`,
              body: `Every failed job in ${name} runs again, including work that may have partly finished.`,
              confirm: 'Retry all',
              run: () => run.mutate({ type: 'retry_all', queue: name, state: 'failed' }),
            })
          }
        >
          Retry all failed
        </Button>
      )}
      {can(toggle) && (
        <Button
          variant="outline"
          disabled={run.isPending}
          onClick={() => run.mutate({ type: toggle, queue: name })}
        >
          <HugeiconsIcon icon={queue.paused ? PlayIcon : PauseIcon} />
          {queue.paused ? 'Resume' : 'Pause'}
        </Button>
      )}
      {can('enqueue') && (
        <Button onClick={() => setAdding(true)}>
          <HugeiconsIcon icon={Add01Icon} />
          Add job
        </Button>
      )}
      {cleanable.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Clean up" />}>
            <HugeiconsIcon icon={MoreHorizontalIcon} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {cleanable.map((state) => (
              <DropdownMenuItem
                key={state}
                variant="destructive"
                onClick={() =>
                  setConfirming({
                    title: `Remove ${plural(counts[state], `${state} job`)}?`,
                    body: `They are deleted from ${name} with their payloads and logs. This cannot be undone.`,
                    confirm: `Remove ${state} jobs`,
                    run: () => run.mutate({ type: 'clean', queue: name, state }),
                  })
                }
              >
                Remove {STATE[state].label.toLowerCase()} jobs
                <span className="num ml-auto text-xs">{formatCount(counts[state])}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {adding && <AddJob source={queue.source} queue={name} onClose={() => setAdding(false)} />}
      <Confirm request={confirming} onClose={() => setConfirming(null)} />
    </>
  )
}

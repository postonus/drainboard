import { Link } from '@tanstack/react-router'
import {
  createColumnHelper,
  rowSelectionFeature,
  tableFeatures,
  useTable,
  type RowSelectionState,
} from '@tanstack/react-table'
import { useState } from 'react'

import { Confirm, type ConfirmRequest } from '@/components/confirm'
import { Ago, Panel } from '@/components/page'
import { rowLink } from '@/components/row-link'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCan } from '@/lib/access'
import type { Job, State } from '@/lib/api'
import { formatDuration, plural } from '@/lib/format'
import { appliesTo, JOB_ACTION_LABEL, type JobAction } from '@/lib/job-actions'
import { useListKeys } from '@/lib/list-keys'
import { useRunAction } from '@/lib/mutations'
import { cn } from '@/lib/utils'

const features = tableFeatures({ rowSelectionFeature })
const helper = createColumnHelper<typeof features, Job>()

const TIME: Record<State, { header: string; at: (job: Job) => number | null }> = {
  waiting: { header: 'Added', at: (job) => job.createdAt },
  blocked: { header: 'Added', at: (job) => job.createdAt },
  active: { header: 'Started', at: (job) => job.startedAt },
  delayed: { header: 'Runs', at: (job) => job.runAt },
  retrying: { header: 'Runs', at: (job) => job.runAt },
  completed: { header: 'Finished', at: (job) => job.finishedAt },
  failed: { header: 'Failed', at: (job) => job.finishedAt },
  cancelled: { header: 'Cancelled', at: (job) => job.finishedAt },
}

const runTime = (job: Job) =>
  job.startedAt !== null && job.finishedAt !== null ? job.finishedAt - job.startedAt : null

const columns = helper.columns([
  helper.display({
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        aria-label="Select every job on this page"
        checked={table.getIsAllRowsSelected()}
        indeterminate={table.getIsSomeRowsSelected() && !table.getIsAllRowsSelected()}
        onCheckedChange={(checked) => table.toggleAllRowsSelected(checked)}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label={`Select job ${row.original.id}`}
        className="relative z-10"
        checked={row.getIsSelected()}
        onCheckedChange={(checked) => row.toggleSelected(checked)}
      />
    ),
  }),
  helper.accessor('name', {
    header: 'Job',
    cell: ({ row: { original: job } }) => (
      <div className="flex min-w-0 flex-col">
        <Link
          from="/queues/$source/$queue"
          to="/queues/$source/$queue/jobs/$id"
          params={(old) => ({ ...old, id: job.id })}
          search={(old) => old}
          data-row={job.id}
          className={cn(rowLink, 'truncate')}
        >
          {job.name}
        </Link>
        <span className="text-muted-foreground truncate font-mono text-xs">{job.id}</span>
        {job.error && <span className="text-destructive truncate text-xs">{job.error}</span>}
      </div>
    ),
  }),
  helper.accessor('attempts', {
    header: 'Attempts',
    cell: ({ row: { original: job } }) => (
      <span className="num">
        {job.attempts} of {job.maxAttempts}
      </span>
    ),
  }),
  helper.accessor(runTime, {
    id: 'run',
    header: 'Run time',
    cell: ({ getValue }) => {
      const ms = getValue()
      return ms !== null && <span className="num">{formatDuration(ms)}</span>
    },
  }),
  helper.display({ id: 'time', cell: ({ row }) => <Ago at={TIME[row.original.state].at(row.original)} /> }),
])

const CELL: Record<string, string> = {
  select: 'w-10 pl-4',
  name: 'w-full max-w-0',
  attempts: 'text-right max-md:hidden',
  run: 'text-right max-md:hidden',
  time: 'pr-4 text-right',
}

const BULK: JobAction[] = ['retry', 'promote', 'cancel', 'remove']

export function JobTable({
  source,
  queue,
  state,
  jobs,
}: {
  source: string
  queue: string
  state: State
  jobs: Job[]
}) {
  const [selection, setSelection] = useState<RowSelectionState>({})
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null)
  const can = useCan(source)
  const run = useRunAction(source)
  const bulk = BULK.filter((action) => can(action) && appliesTo(action, state))
  const table = useTable({
    features,
    columns: bulk.length > 0 ? columns : columns.filter((column) => column.id !== 'select'),
    data: jobs,
    state: { rowSelection: selection },
    onRowSelectionChange: setSelection,
    getRowId: (job) => job.id,
  })
  const selected = jobs.filter((job) => selection[job.id]).map((job) => job.id)
  const canRetry = bulk.includes('retry')
  const ref = useListKeys({
    onRetry: canRetry ? (id) => run.mutate({ type: 'retry', queue, ids: [id] }) : undefined,
  })

  const start = (action: JobAction) => {
    const act = () =>
      run.mutate({ type: action, queue, ids: selected }, { onSuccess: () => setSelection({}) })
    if (action !== 'remove' && action !== 'cancel') return act()
    const jobsText = plural(selected.length, 'job')
    setConfirming({
      title: action === 'remove' ? `Remove ${jobsText}?` : `Cancel ${jobsText}?`,
      body:
        action === 'remove'
          ? `They are deleted from ${queue} with their payloads and logs. This cannot be undone.`
          : `They will not run. Work a job has already done is not reversed.`,
      confirm: action === 'remove' ? `Remove ${jobsText}` : `Cancel ${jobsText}`,
      run: act,
    })
  }

  return (
    <Panel>
      {selected.length > 0 && (
        <div
          role="toolbar"
          aria-label="Selected jobs"
          className="bg-card sticky top-12 z-20 flex flex-wrap items-center gap-2 border-b px-4 py-2 md:top-0"
        >
          <span className="num mr-2 font-medium">{selected.length} selected</span>
          {bulk.map((action) => (
            <Button
              key={action}
              size="sm"
              variant={action === 'remove' ? 'destructive' : 'outline'}
              disabled={run.isPending}
              onClick={() => start(action)}
            >
              {action === 'cancel' ? 'Cancel jobs' : JOB_ACTION_LABEL[action]}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setSelection({})}>
            Clear
          </Button>
        </div>
      )}
      <div ref={ref}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="text-xs hover:bg-transparent">
                {group.headers.map((header) => (
                  <TableHead key={header.id} className={CELL[header.column.id]}>
                    {header.column.id === 'time' ? TIME[state].header : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                className="relative"
                data-state={row.getIsSelected() ? 'selected' : undefined}
              >
                {row.getAllCells().map((cell) => (
                  <TableCell key={cell.id} className={CELL[cell.column.id]}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Confirm request={confirming} onClose={() => setConfirming(null)} />
    </Panel>
  )
}

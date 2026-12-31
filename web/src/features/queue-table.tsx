import { ArrowDown01Icon, ArrowUp01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link } from '@tanstack/react-router'
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
  type SortingState,
} from '@tanstack/react-table'

import { Lane } from '@/components/lane'
import { Ago, Panel } from '@/components/page'
import { rowLink } from '@/components/row-link'
import { Spark } from '@/components/spark'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Queue } from '@/lib/api'
import { formatCount, formatDuration } from '@/lib/format'
import { useListKeys } from '@/lib/list-keys'
import { backlog } from '@/lib/states'
import { cn } from '@/lib/utils'

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})
const helper = createColumnHelper<typeof features, Queue>()

const columns = helper.columns([
  helper.accessor('name', {
    header: 'Queue',
    sortFn: 'alphanumeric',
    cell: ({ row: { original: queue } }) => (
      <div className="flex min-w-0 flex-col">
        <span className="flex items-center gap-2">
          <Link
            to="/queues/$source/$queue"
            params={{ source: queue.source, queue: queue.name }}
            data-row={`${queue.source}/${queue.name}`}
            className={rowLink}
          >
            {queue.name}
          </Link>
          {queue.paused && <Badge variant="outline">Paused</Badge>}
        </span>
        <span className="text-muted-foreground truncate text-xs">{queue.source}</span>
        <Lane counts={queue.counts} className="mt-1.5 h-1.5 sm:hidden" />
      </div>
    ),
  }),
  helper.accessor((queue) => backlog(queue.counts), {
    id: 'backlog',
    header: 'Backlog',
    sortFn: 'basic',
    cell: ({ row: { original: queue }, getValue }) => (
      <div className="flex min-w-24 items-center gap-3">
        <Lane counts={queue.counts} className="hidden flex-1 sm:flex" />
        <span className="num w-12 text-right max-sm:ml-auto">{formatCount(getValue())}</span>
      </div>
    ),
  }),
  helper.accessor((queue) => queue.counts.failed, {
    id: 'failed',
    header: 'Failed',
    sortFn: 'basic',
    cell: ({ getValue }) => (
      <span className={cn('num', getValue() > 0 ? 'font-medium text-destructive' : 'text-muted-foreground')}>
        {formatCount(getValue())}
      </span>
    ),
  }),
  helper.accessor((queue) => queue.recent.completed + queue.recent.failed, {
    id: 'finished',
    header: 'Last hour',
    sortFn: 'basic',
    cell: ({ row: { original: queue }, getValue }) => (
      <div className="flex items-center justify-end gap-3">
        <Spark values={queue.recent.spark} label="Finished in the last hour" />
        <span className="num w-12 text-right">{formatCount(getValue())}</span>
      </div>
    ),
  }),
  helper.accessor((queue) => queue.recent.runP95 ?? -1, {
    id: 'p95',
    header: 'Run time p95',
    sortFn: 'basic',
    cell: ({ row: { original: queue } }) =>
      queue.recent.runP95 !== null && <span className="num">{formatDuration(queue.recent.runP95)}</span>,
  }),
  helper.accessor((queue) => queue.oldestWaiting ?? Number.MAX_SAFE_INTEGER, {
    id: 'oldest',
    header: 'Oldest waiting',
    sortFn: 'basic',
    cell: ({ row: { original: queue } }) => queue.oldestWaiting !== null && <Ago at={queue.oldestWaiting} />,
  }),
])

const CELL: Record<string, string> = {
  name: 'pl-4 w-full max-w-0 whitespace-normal md:w-auto md:max-w-72',
  backlog: 'text-right sm:w-2/5 sm:text-left',
  failed: 'text-right max-lg:pr-4',
  finished: 'text-right max-lg:hidden',
  p95: 'text-right max-xl:hidden',
  oldest: 'pr-4 text-right max-lg:hidden',
}

export function QueueTable({
  queues,
  sorting,
  onSort,
}: {
  queues: Queue[]
  sorting?: SortingState
  onSort?: (next: { id: string; desc: boolean }) => void
}) {
  const table = useTable({
    features,
    columns,
    data: queues,
    state: { sorting: sorting ?? [] },
    getRowId: (queue) => `${queue.source}/${queue.name}`,
  })
  const ref = useListKeys()

  return (
    <Panel>
      <div ref={ref}>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {group.headers.map((header) => {
                  const sorted = sorting?.find((entry) => entry.id === header.column.id)
                  const label = <table.FlexRender header={header} />
                  return (
                    <TableHead
                      key={header.id}
                      className={cn('text-xs', CELL[header.column.id])}
                      aria-sort={sorted ? (sorted.desc ? 'descending' : 'ascending') : undefined}
                    >
                      {onSort ? (
                        <button
                          type="button"
                          className="focus-visible:ring-ring/50 inline-flex items-center gap-1 rounded-sm outline-none hover:underline focus-visible:ring-3"
                          onClick={() =>
                            onSort({
                              id: header.column.id,
                              desc: sorted
                                ? !sorted.desc
                                : header.column.id !== 'name' && header.column.id !== 'oldest',
                            })
                          }
                        >
                          {label}
                          {sorted && (
                            <HugeiconsIcon
                              icon={sorted.desc ? ArrowDown01Icon : ArrowUp01Icon}
                              className="size-3.5"
                            />
                          )}
                        </button>
                      ) : (
                        label
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} className="relative">
                {row.getAllCells().map((cell) => (
                  <TableCell key={cell.id} className={cn('h-12', CELL[cell.column.id])}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Panel>
  )
}

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import * as z from 'zod'

import { StateDot } from '@/components/lane'
import { CHART_VIEWS, MetricsPanel, Picker, rangeOptions, viewOptions } from '@/components/metrics-panel'
import { Empty, Loaded, Page, Panel } from '@/components/page'
import { SearchBox } from '@/components/search-box'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { JobTable } from '@/features/job-table'
import { QueueActions } from '@/features/queue-actions'
import { useSource } from '@/lib/access'
import { jobsQuery, PAGE_SIZE, queuesQuery, RANGES, type JobPage, type State } from '@/lib/api'
import { formatCount, formatExact, plural } from '@/lib/format'
import { STATE, stateSchema, TAB_ORDER } from '@/lib/states'
import { cn } from '@/lib/utils'

const searchSchema = z.object({
  state: stateSchema.default('failed').catch('failed'),
  q: z.coerce.string().optional().catch(undefined),
  page: z.number().int().min(1).default(1).catch(1),
  range: z.enum(RANGES).default('1h').catch('1h'),
  view: z.enum(CHART_VIEWS).default('throughput').catch('throughput'),
})

export const Route = createFileRoute('/_app/queues/$source/$queue')({
  validateSearch: searchSchema,
  component: QueueDetail,
})

function QueueDetail() {
  const params = Route.useParams()
  const { state, q = '', page, range, view } = Route.useSearch()
  const navigate = Route.useNavigate()
  const queues = useQuery(queuesQuery)
  const queue = queues.data?.find((entry) => entry.source === params.source && entry.name === params.queue)
  const states = useSource(params.source)?.states ?? TAB_ORDER

  if (!queue) {
    return (
      <Page title={params.queue}>
        <Panel>
          <Loaded query={queues}>
            {() => (
              <Empty
                title="This queue no longer exists"
                action={
                  <Link to="/queues" className="underline underline-offset-4">
                    See all queues
                  </Link>
                }
              />
            )}
          </Loaded>
        </Panel>
      </Page>
    )
  }

  return (
    <Page
      title={
        <span className="flex flex-wrap items-center gap-x-2">
          {queue.name}
          <span className="text-muted-foreground font-normal">{queue.source}</span>
          {queue.paused && <Badge variant="outline">Paused</Badge>}
        </span>
      }
      actions={<QueueActions queue={queue} />}
    >
      <section aria-label="Metrics" className="flex flex-col gap-2">
        <div className="flex flex-wrap justify-between gap-2">
          <Picker
            label="Chart"
            options={viewOptions}
            value={view}
            onChange={(next) =>
              navigate({ search: (old) => ({ ...old, view: next }), replace: true, resetScroll: false })
            }
          />
          <Picker
            label="Time range"
            options={rangeOptions}
            value={range}
            onChange={(next) =>
              navigate({ search: (old) => ({ ...old, range: next }), replace: true, resetScroll: false })
            }
          />
        </div>
        <MetricsPanel range={range} view={view} source={queue.source} queue={queue.name} />
      </section>

      <section aria-label="Jobs" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Job state"
            className="-mx-4 flex max-w-[100vw] gap-0.5 overflow-x-auto px-4 md:mx-0 md:px-0"
          >
            {TAB_ORDER.filter((entry) => states.includes(entry)).map((entry) => (
              <Link
                key={entry}
                from={Route.fullPath}
                to="."
                search={(old) => ({ ...old, state: entry, page: 1 })}
                resetScroll={false}
                aria-current={entry === state ? 'page' : undefined}
                className={cn(
                  'flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
                  entry === state ? 'bg-secondary font-medium' : 'text-muted-foreground',
                )}
              >
                <StateDot state={entry} />
                {STATE[entry].label} <span className="num text-xs">{formatCount(queue.counts[entry])}</span>
              </Link>
            ))}
          </nav>
          <SearchBox
            key={state}
            label="Search jobs"
            placeholder="Search id, name or payload"
            value={q}
            onSearch={(value) =>
              navigate({
                search: (old) => ({ ...old, q: value || undefined, page: 1 }),
                replace: true,
                resetScroll: false,
              })
            }
          />
        </div>
        <Jobs source={queue.source} queue={queue.name} state={state} search={q} page={page} />
      </section>
      <Outlet />
    </Page>
  )
}

function Jobs({
  source,
  queue,
  state,
  search,
  page,
}: {
  source: string
  queue: string
  state: State
  search: string
  page: number
}) {
  const query = useQuery(jobsQuery({ source, queue, state, search, offset: (page - 1) * PAGE_SIZE }))
  return (
    <Loaded query={query} rows={8}>
      {(result) =>
        result.jobs.length === 0 ? (
          <Panel>
            <Empty title={search ? `No ${state} job matches “${search}”` : `No ${state} jobs`}>
              {search && result.more && `Searched the first ${plural(result.scanned, 'job')} only.`}
            </Empty>
          </Panel>
        ) : (
          <div className="flex flex-col gap-3">
            <JobTable
              key={`${state}/${search}/${page}`}
              source={source}
              queue={queue}
              state={state}
              jobs={result.jobs}
            />
            <Pager page={page} result={result} searching={search !== ''} />
          </div>
        )
      }
    </Loaded>
  )
}

function Pager({ page, result, searching }: { page: number; result: JobPage; searching: boolean }) {
  const navigate = Route.useNavigate()
  const first = (page - 1) * PAGE_SIZE + 1
  const last = first + result.jobs.length - 1
  const go = (next: number) => navigate({ search: (old) => ({ ...old, page: next }), resetScroll: false })
  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3">
      <p className="num">
        {formatExact(first)} to {formatExact(last)}
        {searching
          ? result.more && `, searched the first ${plural(result.scanned, 'job')}`
          : ` of ${formatExact(result.total)}`}
      </p>
      {(page > 1 || result.more) && (
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => go(page - 1)}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={!result.more} onClick={() => go(page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  )
}

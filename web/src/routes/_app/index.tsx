import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { lazy, Suspense, type ReactNode } from 'react'
import * as z from 'zod'

import { Lane, LaneLegend } from '@/components/lane'
import { CHART_VIEWS, MetricsPanel, Picker, rangeOptions } from '@/components/metrics-panel'
import { Empty, Loaded, Loading, Page, Panel, Section } from '@/components/page'
import { rowLink } from '@/components/row-link'
import { attentionReason } from '@/features/attention'
import { ErrorTable } from '@/features/error-table'
import {
  errorsQuery,
  metricsQuery,
  queuesQuery,
  RANGES,
  sourcesQuery,
  type Counts,
  type Range,
  type Queue,
  type Source,
} from '@/lib/api'
import { plural } from '@/lib/format'

export const Route = createFileRoute('/_app/')({
  validateSearch: z.object({
    range: z.enum(RANGES).default('1h').catch('1h'),
    view: z.enum(CHART_VIEWS).default('throughput').catch('throughput'),
  }),
  component: Overview,
})

const SuccessGauge = lazy(() =>
  import('@/features/success-gauge').then((module) => ({ default: module.SuccessGauge })),
)
const LiveQueue = lazy(() =>
  import('@/features/live-queue').then((module) => ({ default: module.LiveQueue })),
)
const JobFlow = lazy(() => import('@/features/job-flow').then((module) => ({ default: module.JobFlow })))
const FailureHeatmap = lazy(() =>
  import('@/features/failure-heatmap').then((module) => ({ default: module.FailureHeatmap })),
)

const SHOWN = 5
const NEWEST = 8
const RANGE_NOTE: Record<Range, string> = {
  '1h': 'Last hour',
  '6h': 'Last 6 hours',
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
}
const NONE: Counts = {
  waiting: 0,
  active: 0,
  delayed: 0,
  retrying: 0,
  blocked: 0,
  completed: 0,
  failed: 0,
  cancelled: 0,
}

function total(queues: Queue[]): Counts {
  const sum = { ...NONE }
  for (const { counts } of queues) {
    sum.waiting += counts.waiting
    sum.active += counts.active
    sum.delayed += counts.delayed
    sum.retrying += counts.retrying
    sum.blocked += counts.blocked
    sum.completed += counts.completed
    sum.failed += counts.failed
    sum.cancelled += counts.cancelled
  }
  return sum
}

function ChartCard({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <Panel className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[0.9375rem] font-semibold tracking-tight">{title}</h2>
        <span className="text-muted-foreground text-xs whitespace-nowrap">{note}</span>
      </div>
      <Suspense fallback={<Loading rows={4} />}>{children}</Suspense>
    </Panel>
  )
}

function SourceRow({ source, queues }: { source: Source; queues: Queue[] }) {
  const counts = total(queues)
  return (
    <li className="hover:bg-muted/50 relative flex flex-col gap-2 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <Link to="/queues" search={{ source: source.name }} className={rowLink}>
          {source.name}
        </Link>
        <span className="text-muted-foreground text-xs whitespace-nowrap">
          {source.kind} {source.version}
        </span>
      </div>
      {source.healthy ? (
        <>
          <Lane counts={counts} />
          <LaneLegend counts={counts} />
        </>
      ) : (
        <p className="text-destructive [overflow-wrap:anywhere]">{source.error}</p>
      )}
    </li>
  )
}

function Overview() {
  const { range, view } = Route.useSearch()
  const navigate = Route.useNavigate()
  const sources = useQuery(sourcesQuery)
  const metrics = useQuery(metricsQuery(range))
  const queues = useQuery(queuesQuery)
  const errors = useQuery(errorsQuery({ status: 'open' }))

  return (
    <Page
      title="Overview"
      actions={
        <Picker
          label="Time range"
          options={rangeOptions}
          value={range}
          onChange={(next) =>
            navigate({ search: (old) => ({ ...old, range: next }), replace: true, resetScroll: false })
          }
        />
      }
    >
      <MetricsPanel
        range={range}
        view={view}
        onView={(next) =>
          navigate({ search: (old) => ({ ...old, view: next }), replace: true, resetScroll: false })
        }
        aside={
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <ChartCard title="Success rate" note={RANGE_NOTE[range]}>
              <Loaded query={metrics} rows={3}>
                {({ totals }) => <SuccessGauge completed={totals.completed} failed={totals.failed} />}
              </Loaded>
            </ChartCard>
            <ChartCard title="Running or waiting" note="Live">
              <LiveQueue />
            </ChartCard>
          </div>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[3fr_2fr]">
        <ChartCard title="Where jobs went" note="Last hour">
          <Loaded query={queues}>{(list) => <JobFlow queues={list} />}</Loaded>
        </ChartCard>
        <ChartCard title="When jobs fail" note="Last 24 hours, open errors">
          <Loaded query={errors}>
            {(groups) => <FailureHeatmap groups={groups} at={errors.dataUpdatedAt} />}
          </Loaded>
        </ChartCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-[2fr_3fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Section title="Sources">
            <Panel>
              <Loaded query={sources} rows={3}>
                {(list) =>
                  list.length === 0 ? (
                    <Empty title="No sources connected">
                      Start Drainboard with --source name=bullmq+redis://localhost:6379
                    </Empty>
                  ) : (
                    <ul className="divide-y">
                      {list.map((source) => (
                        <SourceRow
                          key={source.name}
                          source={source}
                          queues={(queues.data ?? []).filter((queue) => queue.source === source.name)}
                        />
                      ))}
                    </ul>
                  )
                }
              </Loaded>
            </Panel>
          </Section>
          <Section title="Queues needing attention">
            <Panel>
              <Loaded query={queues} rows={4}>
                {(list) => {
                  const flagged = list
                    .flatMap((queue) => {
                      const reason = attentionReason(queue)
                      return reason ? [{ queue, reason }] : []
                    })
                    .sort((a, b) => b.reason.rank - a.reason.rank)
                  if (flagged.length === 0) return <Empty title="Every queue is keeping up" />
                  return (
                    <ul className="divide-y">
                      {flagged.slice(0, SHOWN).map(({ queue, reason }) => (
                        <li
                          key={`${queue.source}/${queue.name}`}
                          className="hover:bg-muted/50 relative flex flex-col gap-2 px-4 py-3"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                            <Link
                              to="/queues/$source/$queue"
                              params={{ source: queue.source, queue: queue.name }}
                              className={rowLink}
                            >
                              {queue.name}
                            </Link>
                            <span className="text-destructive text-[0.8125rem]">{reason.text}</span>
                          </div>
                          <Lane counts={queue.counts} />
                        </li>
                      ))}
                      {flagged.length > SHOWN && (
                        <li className="text-muted-foreground px-4 py-2 text-xs">
                          {plural(flagged.length - SHOWN, 'more queue')} on the queues page
                        </li>
                      )}
                    </ul>
                  )
                }}
              </Loaded>
            </Panel>
          </Section>
        </div>
        <Section
          title="Newest open errors"
          action={
            <Link to="/errors" className="text-xs underline-offset-4 hover:underline">
              All errors
            </Link>
          }
        >
          <Loaded query={errors} rows={4}>
            {(groups) =>
              groups.length === 0 ? (
                <Panel>
                  <Empty title="No open errors" />
                </Panel>
              ) : (
                <ErrorTable groups={[...groups].sort((a, b) => b.lastAt - a.lastAt).slice(0, NEWEST)} />
              )
            }
          </Loaded>
        </Section>
      </div>
    </Page>
  )
}

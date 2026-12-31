import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { Confirm, type ConfirmRequest } from '@/components/confirm'
import { copyText } from '@/components/copy-button'
import { Ago, Empty, Loaded, Page, Panel, Section } from '@/components/page'
import { rowLink } from '@/components/row-link'
import { Spark } from '@/components/spark'
import { StackView } from '@/components/stack-view'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { agentBrief } from '@/features/agent-brief'
import { useCan, useHasRole } from '@/lib/access'
import { api, errorQuery, unwrap, type ErrorDetail, type ErrorStatus } from '@/lib/api'
import { formatExact, plural } from '@/lib/format'
import { useListKeys } from '@/lib/list-keys'
import { announce, refreshLive } from '@/lib/mutations'

export const Route = createFileRoute('/_app/errors/$id')({
  params: { parse: ({ id }) => ({ id: Number(id) }), stringify: ({ id }) => ({ id: String(id) }) },
  component: ErrorPage,
})

const MOVES: Record<ErrorStatus, { status: ErrorStatus; label: string; done: string }[]> = {
  open: [
    { status: 'resolved', label: 'Resolve', done: 'Resolved. It opens again if it comes back' },
    { status: 'ignored', label: 'Ignore', done: 'Ignored' },
  ],
  resolved: [{ status: 'open', label: 'Reopen', done: 'Reopened' }],
  ignored: [{ status: 'open', label: 'Reopen', done: 'Reopened' }],
}

function ErrorPage() {
  const { id } = Route.useParams()
  const query = useQuery(errorQuery(id))
  if (query.data) return <Detail detail={query.data} />
  return (
    <Page title="Error">
      <Panel>
        <Loaded query={query}>{() => null}</Loaded>
      </Panel>
    </Page>
  )
}

function Detail({ detail }: { detail: ErrorDetail }) {
  const { group, stack, jobs } = detail
  const client = useQueryClient()
  const operator = useHasRole('operator')
  const can = useCan(group.source)
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null)
  const ref = useListKeys()
  const path = { params: { path: { id: group.id } } }

  const move = useMutation({
    mutationFn: (next: { status: ErrorStatus; done: string }) =>
      unwrap(api.PATCH('/errors/{id}', { ...path, body: { status: next.status } })),
    onSuccess: (_, next) => toast.success(next.done),
    onError: (error) => toast.error(error.message),
    onSettled: () => refreshLive(client),
  })
  const retry = useMutation({
    mutationFn: () => unwrap(api.POST('/errors/{id}/retry', path)),
    onSuccess: (result) => announce('retry', group.queue, result),
    onError: (error) => toast.error(error.message),
    onSettled: () => refreshLive(client),
  })

  const facts: [string, ReactNode][] = [
    ['Failures', formatExact(group.count)],
    ['First seen', <Ago key="first" at={group.firstAt} />],
    ['Last seen', <Ago key="last" at={group.lastAt} />],
    [
      'Last 24 hours',
      <Spark key="spark" values={group.spark} label="Failures in the last 24 hours" tone="failure" />,
    ],
    ['Job', group.job],
    [
      'Queue',
      <Link
        key="queue"
        to="/queues/$source/$queue"
        params={{ source: group.source, queue: group.queue }}
        className="underline underline-offset-4"
      >
        {group.queue}
      </Link>,
    ],
  ]

  return (
    <Page
      title={
        <>
          {group.message}
          {group.status !== 'open' && (
            <Badge variant="outline" className="ml-2 align-middle capitalize">
              {group.status}
            </Badge>
          )}
        </>
      }
      actions={
        <>
          {operator &&
            MOVES[group.status].map((next) => (
              <Button
                key={next.status}
                variant="outline"
                disabled={move.isPending}
                onClick={() => move.mutate(next)}
              >
                {next.label}
              </Button>
            ))}
          {can('retry') && jobs.length > 0 && (
            <Button
              variant="outline"
              disabled={retry.isPending}
              onClick={() =>
                setConfirming({
                  title: 'Retry every job with this error?',
                  body: `Failed jobs in ${group.queue} with this error run again, including work that may have partly finished.`,
                  confirm: 'Retry jobs',
                  run: () => retry.mutate(),
                })
              }
            >
              Retry jobs
            </Button>
          )}
          <Button onClick={() => copyText(agentBrief(detail), 'a brief for your coding agent')}>
            Copy for agent
          </Button>
        </>
      }
    >
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="num [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {stack && <StackView stack={stack} />}
      <Section title="Recent jobs">
        <Panel>
          {jobs.length === 0 ? (
            <Empty title="None of these jobs are still in the queue" />
          ) : (
            <div ref={ref}>
              <ul className="divide-y">
                {jobs.map((job) => (
                  <li
                    key={job.id}
                    className="hover:bg-muted/50 relative flex items-baseline justify-between gap-4 px-4 py-2.5"
                  >
                    <span className="flex min-w-0 flex-col">
                      <Link
                        to="/queues/$source/$queue/jobs/$id"
                        params={{ source: group.source, queue: group.queue, id: job.id }}
                        data-row={job.id}
                        className={`${rowLink} font-mono text-xs`}
                      >
                        {job.id}
                      </Link>
                      {job.message !== group.message && (
                        <span className="text-muted-foreground truncate text-xs">{job.message}</span>
                      )}
                    </span>
                    <Ago at={job.at} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
        {group.count > jobs.length && jobs.length > 0 && (
          <p className="text-muted-foreground text-xs">Newest {plural(jobs.length, 'job')} shown.</p>
        )}
      </Section>
      <Confirm request={confirming} onClose={() => setConfirming(null)} />
    </Page>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useRef, useState, type ReactNode } from 'react'

import { Confirm, type ConfirmRequest } from '@/components/confirm'
import { CopyButton } from '@/components/copy-button'
import { JsonView } from '@/components/json-view'
import { StateLabel } from '@/components/lane'
import { LogView } from '@/components/log-view'
import { Loaded } from '@/components/page'
import { StackView } from '@/components/stack-view'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useCan } from '@/lib/access'
import { jobQuery, type Job } from '@/lib/api'
import { formatAgo, formatDate, formatDuration, plural } from '@/lib/format'
import { appliesTo, JOB_ACTION_LABEL, type JobAction } from '@/lib/job-actions'
import { useRunAction } from '@/lib/mutations'

import { EditJob } from './edit-job'

type Address = { source: string; queue: string; id: string }

export function JobPanel({ address, onClose }: { address: Address; onClose: () => void }) {
  const query = useQuery(jobQuery(address.source, address.queue, address.id))
  const title = useRef<HTMLHeadingElement>(null)
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        initialFocus={title}
        className="bg-background gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
      >
        <SheetHeader className="gap-1 pr-14">
          <SheetTitle ref={title} tabIndex={-1} className="text-lg [overflow-wrap:anywhere] outline-none">
            {query.data?.name ?? 'Job'}
          </SheetTitle>
          <p className="text-muted-foreground flex items-center gap-1 font-mono text-xs">
            <span className="min-w-0 [overflow-wrap:anywhere]">{address.id}</span>
            <CopyButton text={address.id} what="job id" />
          </p>
        </SheetHeader>
        <Loaded query={query}>
          {(job) => <JobBody source={address.source} job={job} onRemoved={onClose} />}
        </Loaded>
      </SheetContent>
    </Sheet>
  )
}

function JobBody({ source, job, onRemoved }: { source: string; job: Job; onRemoved: () => void }) {
  const latest = job.failures.at(-1)
  const earlier = job.failures.slice(0, -1).toReversed()
  return (
    <div className="flex flex-col gap-5 px-4 pb-8">
      <JobActions source={source} job={job} onRemoved={onRemoved} />
      <Facts job={job} />
      {latest ? (
        <Block title="Failure">
          <p className="text-destructive font-medium [overflow-wrap:anywhere]">{latest.message}</p>
          {latest.stack && <StackView stack={latest.stack} />}
          {earlier.length > 0 && (
            <details className="group">
              <summary className="focus-visible:ring-ring/50 cursor-pointer rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3">
                {plural(earlier.length, 'earlier attempt')}
              </summary>
              <ol className="mt-3 flex flex-col gap-4">
                {earlier.map((failure) => (
                  <li key={failure.attempt} className="flex flex-col gap-2">
                    <p className="[overflow-wrap:anywhere]">
                      Attempt {failure.attempt}
                      {failure.at !== null && `, ${formatAgo(failure.at)}`}: {failure.message}
                    </p>
                    {failure.stack && <StackView stack={failure.stack} />}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </Block>
      ) : (
        job.error && <p className="text-destructive font-medium [overflow-wrap:anywhere]">{job.error}</p>
      )}
      <JsonView title="Payload" value={job.data} />
      {job.result !== null && job.result !== undefined && <JsonView title="Result" value={job.result} />}
      {job.logs.length > 0 && <LogView lines={job.logs} />}
      <Timeline job={job} />
      <Family source={source} job={job} />
      {job.options !== null && job.options !== undefined && <JsonView title="Options" value={job.options} />}
    </div>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function Facts({ job }: { job: Job }) {
  const progress = typeof job.progress === 'number' ? job.progress : null
  const facts: [string, ReactNode][] = [
    ['State', <StateLabel key="state" state={job.state} />],
    ['Attempts', `${job.attempts} of ${job.maxAttempts}`],
  ]
  if (job.startedAt !== null && job.finishedAt !== null) {
    facts.push(['Run time', formatDuration(job.finishedAt - job.startedAt)])
  }
  if (job.priority > 0) facts.push(['Priority', job.priority])
  if (job.worker)
    facts.push([
      'Worker',
      <span key="worker" className="font-mono text-xs">
        {job.worker}
      </span>,
    ])
  if (job.state === 'active' && progress !== null) {
    facts.push([
      'Progress',
      <span key="progress" className="flex items-center gap-2">
        <progress aria-label="Progress" max={100} value={progress} className="accent-state-active h-2 w-20" />
        <span className="num">{Math.round(progress)}%</span>
      </span>,
    ])
  }
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3">
      {facts.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground text-xs">{label}</dt>
          <dd className="num [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Timeline({ job }: { job: Job }) {
  const pending = job.state === 'delayed' || job.state === 'retrying'
  const events = [
    { label: 'Added', at: job.createdAt },
    ...job.failures
      .filter((failure) => failure.at !== job.finishedAt)
      .map((failure) => ({ label: `Attempt ${failure.attempt} failed`, at: failure.at })),
    { label: 'Last started', at: job.startedAt },
    {
      label: job.state === 'failed' ? 'Failed' : job.state === 'cancelled' ? 'Cancelled' : 'Finished',
      at: job.finishedAt,
    },
    { label: 'Runs next', at: pending ? job.runAt : null },
  ]
    .flatMap(({ label, at }) => (at === null ? [] : [{ label, at }]))
    .sort((a, b) => a.at - b.at)
  return (
    <Block title="Timeline">
      <ol className="flex flex-col">
        {events.map((event, index) => (
          <li
            key={`${event.label}-${event.at}`}
            className="relative flex justify-between gap-4 pb-2.5 pl-5 last:pb-0"
          >
            {index < events.length - 1 && (
              <span
                aria-hidden
                className="bg-input absolute top-3 bottom-0 left-[3.5px] w-px translate-y-0.5"
              />
            )}
            <span aria-hidden className="bg-muted-foreground absolute top-1.5 left-0 size-2 rounded-[2px]" />
            {event.label}
            <time
              dateTime={new Date(event.at).toISOString()}
              className="num text-muted-foreground text-right"
            >
              {formatDate(event.at)}
            </time>
          </li>
        ))}
      </ol>
    </Block>
  )
}

function Family({ source, job }: { source: string; job: Job }) {
  const groups = [
    { title: 'Parent', refs: job.parent ? [job.parent] : [] },
    { title: 'Children', refs: job.children },
  ]
  return groups.map(
    ({ title, refs }) =>
      refs.length > 0 && (
        <Block key={title} title={title}>
          <ul className="bg-card divide-y rounded-lg border">
            {refs.map((ref) => (
              <li
                key={`${ref.queue}/${ref.id}`}
                className="hover:bg-muted/50 relative flex flex-wrap justify-between gap-x-4 px-3 py-2"
              >
                <Link
                  to="/queues/$source/$queue/jobs/$id"
                  params={{ source, queue: ref.queue, id: ref.id }}
                  className="font-medium [overflow-wrap:anywhere] outline-none after:absolute after:inset-0 focus-visible:underline"
                >
                  {ref.name || ref.id}
                </Link>
                <span className="text-muted-foreground">
                  {ref.state ? `${ref.state} in ${ref.queue}` : ref.queue}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      ),
  )
}

function JobActions({ source, job, onRemoved }: { source: string; job: Job; onRemoved: () => void }) {
  const [editing, setEditing] = useState<'edit' | 'retry' | null>(null)
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null)
  const can = useCan(source)
  const run = useRunAction(source)
  const offers = (action: JobAction) => can(action) && appliesTo(action, job.state)
  const act = (type: JobAction, onSuccess?: () => void) =>
    run.mutate(
      { type, queue: job.queue, ids: [job.id] },
      { onSuccess: (result) => result.errors.length === 0 && onSuccess?.() },
    )

  const editable = offers('edit')
  const editAndRetry = editable && offers('retry')
  const shown = offers('retry') || offers('promote') || editable || offers('cancel') || offers('remove')
  if (!shown) return null

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {offers('retry') && (
          <Button disabled={run.isPending} onClick={() => act('retry')}>
            Retry
          </Button>
        )}
        {offers('promote') && (
          <Button disabled={run.isPending} onClick={() => act('promote')}>
            Run now
          </Button>
        )}
        {editable && (
          <Button variant="outline" onClick={() => setEditing(editAndRetry ? 'retry' : 'edit')}>
            {editAndRetry ? 'Edit and retry' : JOB_ACTION_LABEL.edit}
          </Button>
        )}
        {offers('cancel') && (
          <Button
            variant="outline"
            disabled={run.isPending}
            onClick={() =>
              setConfirming({
                title: 'Cancel this job?',
                body:
                  job.state === 'active'
                    ? 'The worker is asked to stop. Work it has already done is not reversed.'
                    : 'It will not run.',
                confirm: 'Cancel job',
                run: () => act('cancel'),
              })
            }
          >
            {JOB_ACTION_LABEL.cancel}
          </Button>
        )}
        {offers('remove') && (
          <Button
            variant="destructive"
            disabled={run.isPending}
            onClick={() =>
              setConfirming({
                title: 'Remove this job?',
                body: `${job.name} is deleted from ${job.queue} with its payload and logs. Jobs it started stay in their queues. This cannot be undone.`,
                confirm: 'Remove job',
                run: () => act('remove', onRemoved),
              })
            }
          >
            {JOB_ACTION_LABEL.remove}
          </Button>
        )}
      </div>
      {editing && (
        <EditJob source={source} job={job} retry={editing === 'retry'} onClose={() => setEditing(null)} />
      )}
      <Confirm request={confirming} onClose={() => setConfirming(null)} />
    </div>
  )
}

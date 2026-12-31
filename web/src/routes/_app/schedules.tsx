import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import * as z from 'zod'

import { Confirm, type ConfirmRequest } from '@/components/confirm'
import { Ago, Empty, Loaded, Page, Panel } from '@/components/page'
import { SearchBox } from '@/components/search-box'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCan } from '@/lib/access'
import { schedulesQuery, type Schedule } from '@/lib/api'
import { formatEvery } from '@/lib/format'
import { useRunAction } from '@/lib/mutations'

export const Route = createFileRoute('/_app/schedules')({
  validateSearch: z.object({ q: z.coerce.string().optional().catch(undefined) }),
  component: Schedules,
})

function Schedules() {
  const { q = '' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const query = useQuery(schedulesQuery)
  const term = q.toLowerCase()
  return (
    <Page
      title="Schedules"
      actions={
        <SearchBox
          label="Filter schedules"
          placeholder="Filter schedules"
          value={q}
          onSearch={(value) => navigate({ search: { q: value || undefined }, replace: true })}
        />
      }
    >
      <Panel>
        <Loaded query={query}>
          {(all) => {
            const schedules = all.filter((item) =>
              `${item.name} ${item.queue} ${item.source}`.toLowerCase().includes(term),
            )
            if (schedules.length === 0) {
              return all.length === 0 ? (
                <Empty title="No schedules">Repeating jobs you add in your code show up here.</Empty>
              ) : (
                <Empty title="No schedule matches this filter" />
              )
            }
            return (
              <Table>
                <TableHeader>
                  <TableRow className="text-xs hover:bg-transparent">
                    <TableHead className="pl-4">Schedule</TableHead>
                    <TableHead>Repeats</TableHead>
                    <TableHead className="text-right">Next run</TableHead>
                    <TableHead className="text-right max-md:hidden">Last run</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {schedules.map((item) => (
                    <ScheduleRow key={`${item.source}/${item.queue}/${item.id}`} schedule={item} />
                  ))}
                </TableBody>
              </Table>
            )
          }}
        </Loaded>
      </Panel>
    </Page>
  )
}

function ScheduleRow({ schedule }: { schedule: Schedule }) {
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null)
  const can = useCan(schedule.source)
  const run = useRunAction(schedule.source)
  const name = schedule.name || schedule.id
  return (
    <TableRow>
      <TableCell className="w-full max-w-0 pl-4 whitespace-normal">
        <span className="block font-medium [overflow-wrap:anywhere]">{name}</span>
        <Link
          to="/queues/$source/$queue"
          params={{ source: schedule.source, queue: schedule.queue }}
          className="text-muted-foreground text-xs [overflow-wrap:anywhere] underline-offset-4 hover:underline"
        >
          {schedule.queue}
        </Link>
      </TableCell>
      <TableCell>
        {schedule.pattern ? (
          <code className="font-mono text-xs">{schedule.pattern}</code>
        ) : (
          formatEvery(schedule.everyMs)
        )}
        {schedule.zone && <span className="text-muted-foreground block text-xs">{schedule.zone}</span>}
      </TableCell>
      <TableCell className="text-right">
        <Ago at={schedule.nextRun} />
      </TableCell>
      <TableCell className="text-right max-md:hidden">
        <Ago at={schedule.lastRun} />
      </TableCell>
      <TableCell className="pr-4 text-right">
        {can('remove_schedule') && (
          <Button
            variant="ghost"
            size="sm"
            disabled={run.isPending}
            aria-label={`Remove ${name}`}
            onClick={() =>
              setConfirming({
                title: `Remove the schedule ${name}?`,
                body: `It stops adding jobs to ${schedule.queue}. Your code may add it again when it next starts.`,
                confirm: 'Remove schedule',
                run: () => run.mutate({ type: 'remove_schedule', queue: schedule.queue, ids: [schedule.id] }),
              })
            }
          >
            Remove
          </Button>
        )}
        <Confirm request={confirming} onClose={() => setConfirming(null)} />
      </TableCell>
    </TableRow>
  )
}

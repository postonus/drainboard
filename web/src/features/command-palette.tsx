import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useDeferredValue, useState } from 'react'

import { StateLabel } from '@/components/lane'
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { findJobQuery, queuesQuery } from '@/lib/api'

const PAGES = [
  { to: '/', label: 'Overview' },
  { to: '/queues', label: 'Queues' },
  { to: '/errors', label: 'Errors' },
  { to: '/schedules', label: 'Schedules' },
  { to: '/settings', label: 'Settings' },
] as const

const matches = (text: string, term: string) => text.toLowerCase().includes(term.toLowerCase())

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('')
  const term = useDeferredValue(text.trim())
  const navigate = useNavigate()
  const queues = useQuery(queuesQuery).data ?? []
  const found = useQuery(findJobQuery(term))

  const pages = PAGES.filter((page) => matches(page.label, term))
  const queueHits = queues.filter((queue) => matches(`${queue.source} ${queue.name}`, term)).slice(0, 8)
  const jobs = term ? (found.data ?? []) : []

  const go = (run: () => Promise<void>) => {
    onClose()
    void run()
  }

  return (
    <CommandDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Search"
      description="Jump to a page, a queue or a job id"
    >
      <Command shouldFilter={false}>
        <CommandInput placeholder="Queue, page or job id" value={text} onValueChange={setText} />
        <CommandList>
          {jobs.length > 0 && (
            <CommandGroup heading="Jobs">
              {jobs.map(({ source, job }) => (
                <CommandItem
                  key={`${source}/${job.queue}/${job.id}`}
                  value={`job/${source}/${job.queue}/${job.id}`}
                  onSelect={() =>
                    go(() =>
                      navigate({
                        to: '/queues/$source/$queue/jobs/$id',
                        params: { source, queue: job.queue, id: job.id },
                        search: { state: job.state },
                      }),
                    )
                  }
                >
                  <span className="truncate font-medium">{job.name}</span>
                  <span className="text-muted-foreground truncate">{job.queue}</span>
                  <span className="ml-auto text-xs">
                    <StateLabel state={job.state} />
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {queueHits.length > 0 && (
            <CommandGroup heading="Queues">
              {queueHits.map((queue) => (
                <CommandItem
                  key={`${queue.source}/${queue.name}`}
                  value={`queue/${queue.source}/${queue.name}`}
                  onSelect={() =>
                    go(() =>
                      navigate({
                        to: '/queues/$source/$queue',
                        params: { source: queue.source, queue: queue.name },
                      }),
                    )
                  }
                >
                  <span className="truncate">{queue.name}</span>
                  <span className="text-muted-foreground ml-auto truncate">{queue.source}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {pages.length > 0 && (
            <CommandGroup heading="Pages">
              {pages.map((page) => (
                <CommandItem
                  key={page.to}
                  value={`page${page.to}`}
                  onSelect={() => go(() => navigate({ to: page.to }))}
                >
                  {page.label}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {jobs.length + queueHits.length + pages.length === 0 && (
            <p role="status" className="text-muted-foreground py-8 text-center">
              {found.isFetching ? 'Looking for that job id' : 'No page, queue or job id matches'}
            </p>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

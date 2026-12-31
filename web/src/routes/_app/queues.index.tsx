import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import * as z from 'zod'

import { Empty, Loaded, Page, Panel } from '@/components/page'
import { SearchBox } from '@/components/search-box'
import { SourceSelect } from '@/components/source-select'
import { QueueTable } from '@/features/queue-table'
import { queuesQuery } from '@/lib/api'

const searchSchema = z.object({
  q: z.coerce.string().optional().catch(undefined),
  source: z.coerce.string().optional().catch(undefined),
  sort: z
    .enum(['name', 'backlog', 'failed', 'finished', 'p95', 'oldest'])
    .default('backlog')
    .catch('backlog'),
  desc: z.boolean().default(true).catch(true),
})

export const Route = createFileRoute('/_app/queues/')({ validateSearch: searchSchema, component: Queues })

function Queues() {
  const { q = '', source, sort, desc } = Route.useSearch()
  const navigate = Route.useNavigate()
  const query = useQuery(queuesQuery)
  const term = q.toLowerCase()

  return (
    <Page
      title="Queues"
      actions={
        <>
          <SearchBox
            label="Filter queues"
            placeholder="Filter queues"
            value={q}
            onSearch={(value) =>
              navigate({ search: (old) => ({ ...old, q: value || undefined }), replace: true })
            }
          />
          <SourceSelect
            value={source}
            onChange={(next) => navigate({ search: (old) => ({ ...old, source: next }), replace: true })}
          />
        </>
      }
    >
      <Loaded query={query} rows={10}>
        {(queues) => {
          const shown = queues.filter(
            (queue) => (!source || queue.source === source) && queue.name.toLowerCase().includes(term),
          )
          if (shown.length > 0) {
            return (
              <QueueTable
                queues={shown}
                sorting={[{ id: sort, desc }]}
                onSort={(next) =>
                  navigate({
                    search: (old) => ({
                      ...old,
                      sort: searchSchema.shape.sort.parse(next.id),
                      desc: next.desc,
                    }),
                    replace: true,
                  })
                }
              />
            )
          }
          return (
            <Panel>
              {queues.length === 0 ? (
                <Empty title="No queues yet">A queue shows up here as soon as its first job is added.</Empty>
              ) : (
                <Empty title="No queue matches these filters" />
              )}
            </Panel>
          )
        }}
      </Loaded>
    </Page>
  )
}

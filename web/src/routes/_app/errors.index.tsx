import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import * as z from 'zod'

import { Picker } from '@/components/metrics-panel'
import { Empty, Loaded, Page, Panel } from '@/components/page'
import { SearchBox } from '@/components/search-box'
import { SourceSelect } from '@/components/source-select'
import { ErrorTable } from '@/features/error-table'
import { errorsQuery } from '@/lib/api'

const STATUSES = [
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'ignored', label: 'Ignored' },
] as const

const searchSchema = z.object({
  status: z.enum(['open', 'resolved', 'ignored']).default('open').catch('open'),
  q: z.coerce.string().optional().catch(undefined),
  source: z.coerce.string().optional().catch(undefined),
})

export const Route = createFileRoute('/_app/errors/')({ validateSearch: searchSchema, component: Errors })

function Errors() {
  const { status, q, source } = Route.useSearch()
  const navigate = Route.useNavigate()
  const query = useQuery(errorsQuery({ status, source, search: q }))
  return (
    <Page
      title="Errors"
      actions={
        <>
          <SearchBox
            label="Search errors"
            placeholder="Search message, job or queue"
            value={q ?? ''}
            onSearch={(value) =>
              navigate({ search: (old) => ({ ...old, q: value || undefined }), replace: true })
            }
          />
          <SourceSelect
            value={source}
            onChange={(next) => navigate({ search: (old) => ({ ...old, source: next }), replace: true })}
          />
          <Picker
            label="Status"
            options={STATUSES}
            value={status}
            onChange={(next) => navigate({ search: (old) => ({ ...old, status: next }) })}
          />
        </>
      }
    >
      <Loaded query={query} rows={8}>
        {(groups) =>
          groups.length > 0 ? (
            <ErrorTable groups={groups} />
          ) : (
            <Panel>
              <Empty
                title={q || source ? `No ${status} error matches these filters` : `No ${status} errors`}
              />
            </Panel>
          )
        }
      </Loaded>
    </Page>
  )
}

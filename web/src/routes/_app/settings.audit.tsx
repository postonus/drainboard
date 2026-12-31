import { useInfiniteQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

import { Ago, Empty, Loaded, Panel, Topic } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { adminOnly } from '@/lib/admin-only'
import { auditQuery } from '@/lib/api'

export const Route = createFileRoute('/_app/settings/audit')({ beforeLoad: adminOnly, component: Audit })

function Audit() {
  const query = useInfiniteQuery(auditQuery)
  return (
    <Topic title="Audit log">
      <Panel>
        <Loaded query={query}>
          {({ pages }) => {
            const entries = pages.flat()
            if (entries.length === 0) return <Empty title="Nobody has changed anything yet" />
            return (
              <Table>
                <TableHeader>
                  <TableRow className="text-xs hover:bg-transparent">
                    <TableHead className="pl-4">Who</TableHead>
                    <TableHead>What</TableHead>
                    <TableHead className="pr-4 text-right">When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="max-w-32 truncate pl-4 font-medium">{entry.actor}</TableCell>
                      <TableCell className="w-full max-w-0 whitespace-normal">
                        <span className="[overflow-wrap:anywhere]">
                          <span className="inline-block first-letter:uppercase">
                            {entry.action.replaceAll('_', ' ')}
                          </span>{' '}
                          {entry.target}
                        </span>
                        {entry.detail && (
                          <span className="text-muted-foreground block text-xs [overflow-wrap:anywhere]">
                            {entry.detail}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <Ago at={entry.at} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )
          }}
        </Loaded>
      </Panel>
      {query.hasNextPage && (
        <Button
          variant="outline"
          className="self-start"
          disabled={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
        >
          Show older
        </Button>
      )}
    </Topic>
  )
}

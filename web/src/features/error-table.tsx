import { Link } from '@tanstack/react-router'

import { Ago, Panel } from '@/components/page'
import { rowLink } from '@/components/row-link'
import { Spark } from '@/components/spark'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { ErrorGroup } from '@/lib/api'
import { formatCount } from '@/lib/format'
import { useListKeys } from '@/lib/list-keys'

export function ErrorTable({ groups }: { groups: ErrorGroup[] }) {
  const ref = useListKeys()
  return (
    <Panel>
      <div ref={ref}>
        <Table>
          <TableHeader>
            <TableRow className="text-xs hover:bg-transparent">
              <TableHead className="pl-4">Error</TableHead>
              <TableHead className="max-lg:hidden">Last 24 hours</TableHead>
              <TableHead className="text-right">Count</TableHead>
              <TableHead className="pr-4 text-right max-sm:hidden">Last seen</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => (
              <TableRow key={group.id} className="relative">
                <TableCell className="h-12 w-full max-w-0 pl-4 whitespace-normal">
                  <Link
                    to="/errors/$id"
                    params={{ id: group.id }}
                    data-row={group.id}
                    className={`${rowLink} line-clamp-2`}
                  >
                    {group.message}
                  </Link>
                  <span className="text-muted-foreground block truncate text-xs">
                    {group.job} in {group.queue}
                  </span>
                </TableCell>
                <TableCell className="max-lg:hidden">
                  <Spark values={group.spark} label="Failures in the last 24 hours" tone="failure" />
                </TableCell>
                <TableCell className="num text-right font-medium max-sm:pr-4">
                  {formatCount(group.count)}
                </TableCell>
                <TableCell className="pr-4 text-right max-sm:hidden">
                  <Ago at={group.lastAt} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Panel>
  )
}

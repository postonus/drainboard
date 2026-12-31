import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/api'
import { formatAgo, formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export function Page({
  title,
  actions,
  children,
}: {
  title: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex min-h-8 flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-balance [overflow-wrap:anywhere]">
          {title}
        </h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  )
}

export function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-[0.9375rem] font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Topic({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3">
      {action && <div className="flex justify-end">{action}</div>}
      {children}
    </section>
  )
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('overflow-clip rounded-xl border bg-card shadow-xs', className)}>{children}</div>
}

export function Empty({
  title,
  children,
  action,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="text-muted-foreground max-w-prose text-pretty">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Problem({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const gone = error instanceof ApiError && error.code === 'not_found'
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <HugeiconsIcon icon={Alert02Icon} className="text-destructive size-5" />
      <p className="max-w-prose text-pretty [overflow-wrap:anywhere]">{error.message}</p>
      {onRetry && !gone && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function Loading({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-3 p-4">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-5" style={{ width: `${92 - ((index * 17) % 40)}%` }} />
      ))}
    </div>
  )
}

type QueryLike<T> = { data: T | undefined; error: Error | null; refetch: () => unknown }

export function Loaded<T>({
  query,
  rows,
  children,
}: {
  query: QueryLike<T>
  rows?: number
  children: (data: T) => ReactNode
}) {
  if (query.data !== undefined) return children(query.data)
  if (query.error) return <Problem error={query.error} onRetry={() => query.refetch()} />
  return <Loading rows={rows} />
}

export function Ago({ at, className }: { at: number | null; className?: string }) {
  if (at === null) return <span className={cn('text-muted-foreground', className)}>Never</span>
  return (
    <time
      dateTime={new Date(at).toISOString()}
      title={formatDate(at)}
      className={cn('num whitespace-nowrap', className)}
    >
      {formatAgo(at)}
    </time>
  )
}

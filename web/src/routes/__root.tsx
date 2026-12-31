import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'

import { Empty, Problem } from '@/components/page'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  errorComponent: ({ error, reset }) => (
    <Problem
      error={error instanceof Error ? error : new Error('This page failed to load.')}
      onRetry={reset}
    />
  ),
  notFoundComponent: () => (
    <Empty
      title="Page not found"
      action={
        <Link to="/" className="underline underline-offset-4">
          Go to the overview
        </Link>
      }
    />
  ),
})

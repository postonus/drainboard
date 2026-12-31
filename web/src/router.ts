import { QueryCache, QueryClient } from '@tanstack/react-query'
import { createRouter, type RouterHistory } from '@tanstack/react-router'

import { ApiError, meQuery } from './lib/api'
import { routeTree } from './routeTree.gen'

const FINAL = new Set(['unauthenticated', 'forbidden', 'not_found', 'invalid', 'unsupported'])

export function createApp(history?: RouterHistory) {
  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'unauthenticated') {
          queryClient.removeQueries({ queryKey: meQuery.queryKey })
          void router.invalidate()
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 1_000,
        retry: (count, error) => count < 2 && !(error instanceof ApiError && FINAL.has(error.code)),
      },
    },
  })
  const router = createRouter({
    routeTree,
    history,
    context: { queryClient },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
  })
  return { queryClient, router }
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createApp>['router']
  }
}

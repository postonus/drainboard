import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'

import { meQuery } from './api'

export async function adminOnly({ context }: { context: { queryClient: QueryClient } }) {
  const me = await context.queryClient.ensureQueryData(meQuery)
  if (me.user?.role !== 'admin') throw redirect({ to: '/settings/agent', replace: true })
}

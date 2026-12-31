import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'

import { Shell } from '@/features/shell'
import { meQuery } from '@/lib/api'

export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQuery)
    if (!me.user) throw redirect({ to: '/login', search: { next: location.href } })
  },
  component: () => (
    <Shell>
      <Outlet />
    </Shell>
  ),
})

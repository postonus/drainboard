import { createFileRoute, Link, Outlet } from '@tanstack/react-router'

import { Page } from '@/components/page'
import { useHasRole } from '@/lib/access'

export const Route = createFileRoute('/_app/settings')({ component: Settings })

const TOPICS = [
  { to: '/settings/agent', label: 'Connect an agent', admin: false },
  { to: '/settings/tokens', label: 'API tokens', admin: true },
  { to: '/settings/users', label: 'Users', admin: true },
  { to: '/settings/audit', label: 'Audit log', admin: true },
] as const

function Settings() {
  const admin = useHasRole('admin')
  return (
    <Page title="Settings">
      <div className="flex flex-col gap-5 lg:flex-row lg:gap-8">
        <nav
          aria-label="Settings"
          className="-mx-4 flex shrink-0 gap-0.5 overflow-x-auto px-4 lg:mx-0 lg:w-44 lg:flex-col lg:px-0"
        >
          {TOPICS.filter((topic) => admin || !topic.admin).map((topic) => (
            <Link
              key={topic.to}
              to={topic.to}
              className="text-muted-foreground hover:bg-secondary focus-visible:ring-ring/50 data-[status=active]:bg-secondary data-[status=active]:text-foreground flex h-8 shrink-0 items-center rounded-md px-2.5 whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-inset data-[status=active]:font-medium"
            >
              {topic.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
    </Page>
  )
}

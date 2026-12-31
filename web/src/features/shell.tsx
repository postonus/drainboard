import {
  Alert02Icon,
  Calendar03Icon,
  DashboardSquare01Icon,
  Layers01Icon,
  Logout03Icon,
  Search01Icon,
  Settings01Icon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { formatForDisplay, useHotkey } from '@tanstack/react-hotkeys'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useRouter } from '@tanstack/react-router'
import { lazy, Suspense, useState, type ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useHasRole, useMe } from '@/lib/access'
import { api, done, errorsQuery } from '@/lib/api'
import { formatCount } from '@/lib/format'
import { setTheme, useTheme, type Theme } from '@/lib/theme'

import { Shortcuts } from './shortcuts'

const CommandPalette = lazy(() =>
  import('./command-palette').then((module) => ({ default: module.CommandPalette })),
)

const NAV = [
  { to: '/', label: 'Overview', icon: DashboardSquare01Icon, exact: true },
  { to: '/queues', label: 'Queues', icon: Layers01Icon, exact: false },
  { to: '/errors', label: 'Errors', icon: Alert02Icon, exact: false },
  { to: '/schedules', label: 'Schedules', icon: Calendar03Icon, exact: false },
  { to: '/settings', label: 'Settings', icon: Settings01Icon, exact: false },
] as const

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Match system' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

function Mark() {
  const { demo } = useMe()
  return (
    <Link
      to="/"
      className="focus-visible:ring-sidebar-ring text-foreground flex items-center gap-2 rounded-md text-base font-semibold tracking-tight outline-none focus-visible:ring-3"
    >
      <svg viewBox="0 0 18 16" aria-hidden className="fill-chart-1 h-4 w-4.5">
        <rect width="18" height="3.5" rx="1.75" />
        <rect y="6.25" width="12" height="3.5" rx="1.75" />
        <rect y="12.5" width="6" height="3.5" rx="1.75" />
      </svg>
      Drainboard
      {demo && (
        <Badge variant="outline" className="text-muted-foreground">
          Demo data
        </Badge>
      )}
    </Link>
  )
}

function Navigation({ compact = false }: { compact?: boolean }) {
  const open = useQuery(errorsQuery({ status: 'open' })).data?.length ?? 0
  return (
    <nav aria-label="Main" className={compact ? 'grid grid-cols-5' : 'flex flex-col gap-0.5'}>
      {NAV.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          activeOptions={{ exact: item.exact, includeSearch: false }}
          className={
            compact
              ? 'focus-visible:bg-sidebar-accent data-[status=active]:text-foreground relative flex min-h-13 flex-col items-center justify-center gap-0.5 text-[0.6875rem] outline-none data-[status=active]:font-medium'
              : 'hover:bg-sidebar-accent/60 focus-visible:ring-sidebar-ring data-[status=active]:bg-sidebar-accent data-[status=active]:text-foreground flex h-8 items-center gap-2.5 rounded-lg px-2.5 font-medium transition-colors outline-none focus-visible:ring-3'
          }
        >
          <HugeiconsIcon icon={item.icon} className={compact ? 'size-5' : 'size-4'} />
          {item.label}
          {item.to === '/errors' && open > 0 && (
            <span
              className={
                compact
                  ? 'num bg-destructive absolute top-1.5 left-1/2 ml-2 rounded-full px-1.5 text-[0.625rem] font-semibold text-white dark:text-black'
                  : 'num bg-destructive/10 text-destructive ml-auto rounded-full px-1.5 py-0.5 text-xs leading-none font-semibold'
              }
            >
              {formatCount(open)}
              <span className="sr-only"> open</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  )
}

function UserMenu() {
  const { user, version } = useMe()
  const { theme } = useTheme()
  const client = useQueryClient()
  const router = useRouter()
  const logout = useMutation({
    mutationFn: () => done(api.POST('/logout')),
    onSuccess: async () => {
      client.clear()
      await router.navigate({ to: '/login' })
    },
  })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="hover:bg-sidebar-accent focus-visible:ring-sidebar-ring flex h-8 min-w-0 items-center gap-2 rounded-md px-2.5 outline-none focus-visible:ring-3">
        <HugeiconsIcon icon={UserIcon} className="size-4 shrink-0" />
        <span className="truncate max-md:sr-only">{user?.name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">
            {user?.name}, {user?.role}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => {
            const picked = THEMES.find((option) => option.value === value)
            if (picked) setTheme(picked.value)
          }}
        >
          {THEMES.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => logout.mutate()}>
          <HugeiconsIcon icon={Logout03Icon} />
          Sign out
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <p className="text-muted-foreground px-2 py-1 text-xs">Version {version}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AccessNotice() {
  const me = useMe()
  const operator = useHasRole('operator')
  const text = !me.actions
    ? 'This server is read-only. Start it with --allow-actions to change jobs.'
    : operator
      ? null
      : 'Your role is viewer, so you can look but not change jobs.'
  if (!text) return null
  return <p className="text-muted-foreground border-b px-4 py-1.5 text-center text-xs">{text}</p>
}

export function Shell({ children }: { children: ReactNode }) {
  const [palette, setPalette] = useState(false)
  const [shortcuts, setShortcuts] = useState(false)
  useHotkey('Mod+K', () => setPalette((open) => !open), { ignoreInputs: false })
  useHotkey('?', () => setShortcuts(true))

  const search = (
    <button
      type="button"
      onClick={() => setPalette(true)}
      className="bg-card hover:border-input focus-visible:ring-sidebar-ring flex h-8 items-center gap-2 rounded-lg border px-2.5 text-left shadow-xs transition-colors outline-none focus-visible:ring-3"
    >
      <HugeiconsIcon icon={Search01Icon} className="size-4" />
      <span className="flex-1">Search</span>
      <kbd className="bg-muted rounded px-1.5 py-0.5 font-sans text-[0.6875rem] leading-none max-md:hidden">
        {formatForDisplay('Mod+K')}
      </kbd>
    </button>
  )

  return (
    <div className="min-h-svh md:pl-56">
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <aside className="bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-30 hidden w-56 flex-col gap-4 border-r p-3 md:flex">
        <div className="px-2.5 pt-1.5">
          <Mark />
        </div>
        {search}
        <Navigation />
        <div className="mt-auto flex flex-col">
          <UserMenu />
        </div>
      </aside>
      <header className="bg-sidebar text-sidebar-foreground sticky top-0 z-30 flex h-12 items-center justify-between gap-3 border-b px-4 md:hidden">
        <Mark />
        <div className="flex items-center gap-1">
          {search}
          <UserMenu />
        </div>
      </header>
      <AccessNotice />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-352 px-4 py-6 outline-none max-md:pb-20 md:px-8"
      >
        {children}
      </main>
      <div className="bg-sidebar text-sidebar-foreground fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] md:hidden">
        <Navigation compact />
      </div>
      {palette && (
        <Suspense>
          <CommandPalette onClose={() => setPalette(false)} />
        </Suspense>
      )}
      <Shortcuts open={shortcuts} onOpenChange={setShortcuts} />
    </div>
  )
}

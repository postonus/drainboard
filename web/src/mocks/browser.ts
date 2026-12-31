import { setupWorker } from 'msw/browser'

import { createHandlers, type Scenario } from './handlers'

const SCENARIOS: Record<string, Partial<Scenario>> = {
  admin: {},
  viewer: { role: 'viewer' },
  readonly: { actions: false },
  setup: { signedIn: false, setup: true, empty: true },
  login: { signedIn: false },
  empty: { empty: true },
}

export async function startMocks() {
  const asked = new URLSearchParams(window.location.search).get('mock')
  if (asked) sessionStorage.setItem('mock', asked)
  const chosen = SCENARIOS[sessionStorage.getItem('mock') ?? 'admin']
  const scenario: Scenario = {
    role: 'admin',
    actions: true,
    signedIn: true,
    setup: false,
    empty: false,
    ...chosen,
  }
  await setupWorker(...createHandlers(scenario)).start({ quiet: true })
}

import { createMemoryHistory } from '@tanstack/react-router'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setupServer } from 'msw/node'
import { toast } from 'sonner'
import { afterEach, expect, test, vi } from 'vitest'

import { App } from '@/app'
import { createHandlers, DEMO_PASSWORD, type Scenario } from '@/mocks/handlers'

let stop = () => {}

function open(path: string, scenario: Partial<Scenario> = {}) {
  const server = setupServer(
    ...createHandlers({
      role: 'admin',
      actions: true,
      signedIn: true,
      setup: false,
      empty: false,
      ...scenario,
    }),
  )
  server.listen()
  stop = () => server.close()
  const user = userEvent.setup()
  const history = createMemoryHistory({ initialEntries: [path] })
  render(<App history={history} />)
  return { user, history, server }
}

afterEach(() => {
  toast.dismiss()
  cleanup()
  stop()
})

test('an operator signs in, finds a failed job, fixes its payload and retries it', async () => {
  const { user, history, server } = open('/queues?q=pay', { signedIn: false })
  const sent: string[] = []
  server.events.on('request:start', async ({ request }) => {
    if (request.url.includes('/actions/')) sent.push(await request.clone().text())
  })

  await user.type(await screen.findByLabelText('Name'), 'sam')
  await user.type(screen.getByLabelText('Password'), 'wrong password')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('do not match')
  await user.clear(screen.getByLabelText('Password'))
  await user.type(screen.getByLabelText('Password'), DEMO_PASSWORD)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))

  await user.click(await screen.findByRole('link', { name: 'payments' }))
  expect(screen.queryByRole('link', { name: 'emails' })).not.toBeInTheDocument()
  await screen.findByRole('link', { name: /^Failed 184/ })

  await user.type(await screen.findByLabelText('Search jobs'), 'ord_88117')
  await waitFor(() => expect(screen.getAllByRole('checkbox', { name: /Select job/ })).toHaveLength(1))
  expect(history.location.href).toContain('q=ord_88117')
  await user.click(screen.getByRole('link', { name: 'charge-card' }))

  const panel = await screen.findByRole('dialog', { name: 'charge-card' })
  expect(history.location.pathname).toBe('/queues/shop/payments/jobs/918139')
  await user.click(await within(panel).findByRole('button', { name: 'Edit and retry' }))
  const payload = await screen.findByLabelText('Payload', { selector: 'textarea' })
  await user.clear(payload)
  await user.click(payload)
  await user.paste('{"orderId": ')
  await user.click(screen.getByRole('button', { name: 'Save and retry' }))
  expect(await screen.findByText(/This is not valid JSON/)).toBeVisible()
  await user.clear(payload)
  await user.click(payload)
  await user.paste('{"orderId":"ord_fixed","ref":12345678901234567890}')
  await user.click(screen.getByRole('button', { name: 'Save and retry' }))

  expect(await screen.findByText('Retried 1 job')).toBeVisible()
  expect(sent[0]).toContain('"ref":12345678901234567890')
  await waitFor(() => expect(within(panel).getByText('Waiting')).toBeVisible())
  expect(within(panel).getByLabelText('Payload')).toHaveTextContent('ord_fixed')
  expect(within(panel).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
  await user.click(within(panel).getByRole('button', { name: 'Close' }))
  expect(await screen.findByRole('link', { name: /^Failed 183/ })).toBeVisible()

  await user.click(screen.getAllByRole('link', { name: 'Overview' })[0]!)
  expect(await screen.findByText('Jobs are ready to run, but no worker is connected.')).toBeVisible()
  expect(screen.getByText('Start or redeploy the worker for this queue.')).toBeVisible()
})

test('selected jobs are removed only after the warning is accepted', async () => {
  const { user } = open('/queues/shop/image-resize?state=failed')

  await user.click(await screen.findByRole('checkbox', { name: 'Select every job on this page' }))
  const toolbar = screen.getByRole('toolbar', { name: 'Selected jobs' })
  await user.click(within(toolbar).getByRole('button', { name: 'Remove' }))
  let warning = await screen.findByRole('alertdialog', { name: 'Remove 6 jobs?' })
  expect(warning).toHaveTextContent('cannot be undone')
  await user.click(within(warning).getByRole('button', { name: 'Keep' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  expect(screen.getByRole('link', { name: /^Failed 6/ })).toBeVisible()

  await user.click(within(toolbar).getByRole('button', { name: 'Remove' }))
  warning = await screen.findByRole('alertdialog', { name: 'Remove 6 jobs?' })
  await user.click(within(warning).getByRole('button', { name: 'Remove 6 jobs' }))
  expect(await screen.findByText('No failed jobs')).toBeVisible()
})

test.each([
  ['a viewer', { role: 'viewer' }, 'Your role is viewer'],
  ['a read-only server', { actions: false }, 'This server is read-only'],
] as const)('%s sees jobs but no way to change them', async (_, scenario, notice) => {
  open('/queues/shop/payments/jobs/918142', scenario)

  const panel = await screen.findByRole('dialog', { name: 'charge-card' })
  expect(await within(panel).findByLabelText('Payload')).toHaveTextContent('ord_88120')
  expect(screen.getAllByText(new RegExp(notice))).toHaveLength(1)
  for (const name of ['Retry', 'Edit and retry', 'Remove', 'Pause', 'Add job', 'Retry all failed']) {
    expect(screen.queryByRole('button', { name, hidden: true })).not.toBeInTheDocument()
  }
  expect(screen.queryByRole('checkbox', { hidden: true })).not.toBeInTheDocument()
})

test('an error is briefed to an agent, resolved and reopened', async () => {
  const { user, history } = open('/')

  await user.click(await screen.findByRole('link', { name: 'All errors' }))
  await user.type(await screen.findByLabelText('Search errors'), 'template')
  await waitFor(() => expect(screen.queryByRole('link', { name: /Card processor/ })).not.toBeInTheDocument())
  await user.click(screen.getByRole('link', { name: /Template shipping-update/ }))

  await user.click(await screen.findByRole('button', { name: 'Copy for agent' }))
  const brief = await navigator.clipboard.readText()
  expect(brief).toContain('Template shipping-update is missing the variable trackingUrl')
  expect(brief).toContain('/app/src/email/render.ts:27:9')
  expect(brief).toContain('`emails` on source `shop`')

  await user.click(screen.getByRole('button', { name: 'Resolve' }))
  await user.click(await screen.findByRole('button', { name: 'Reopen' }))
  await user.click(await screen.findByRole('button', { name: 'Retry jobs' }))
  const warning = await screen.findByRole('alertdialog')
  await user.click(within(warning).getByRole('button', { name: 'Retry jobs' }))
  expect(await screen.findByText('Retried 23 jobs')).toBeVisible()
  expect(await screen.findByText('None of these jobs are still in the queue')).toBeVisible()
  expect(history.location.pathname).toMatch(/^\/errors\/\d+$/)
})

test('the keyboard finds a job by id and moves through a list', async () => {
  const { user, history, server } = open('/queues?sort=name&desc=false')

  await screen.findByRole('link', { name: 'captions' })
  await user.keyboard('jj')
  expect(screen.getByRole('link', { name: 'emails' })).toHaveFocus()
  await user.keyboard('k')
  expect(screen.getByRole('link', { name: 'captions' })).toHaveFocus()

  const mac = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux')
  await user.keyboard('{Control>}k{/Control}')
  await user.type(await screen.findByPlaceholderText('Queue, page or job id'), '918142')
  await user.click(await screen.findByRole('option', { name: /charge-card/ }))
  expect(await screen.findByRole('dialog', { name: 'charge-card' })).toBeVisible()
  expect(history.location.pathname).toBe('/queues/shop/payments/jobs/918142')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await user.click(document.body)
  const posts: string[] = []
  server.events.on('request:start', ({ request }) => {
    if (request.method === 'POST') posts.push(new URL(request.url).pathname)
  })
  await user.keyboard('jr')
  expect(await screen.findByRole('link', { name: /^Failed 183/ })).toBeVisible()
  expect(posts).toEqual(['/api/v1/actions/shop'])
  mac.mockRestore()
})

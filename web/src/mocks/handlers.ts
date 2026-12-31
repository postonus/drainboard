import { http, HttpResponse, type HttpHandler } from 'msw'
import * as z from 'zod'

import {
  RANGES,
  type Action,
  type ActionResult,
  type AuditEntry,
  type ErrorDetail,
  type ErrorGroup,
  type Job,
  type JobPage,
  type Me,
  type Role,
} from '@/lib/api'
import { stateSchema } from '@/lib/states'

import {
  buildAudit,
  buildDiagnosis,
  buildMetrics,
  buildSchedules,
  buildSources,
  buildTokens,
  buildUsers,
  buildWorld,
  toGroup,
  toQueue,
} from './data'

export type Scenario = { role: Role; actions: boolean; signedIn: boolean; setup: boolean; empty: boolean }

const PATH = '*/api/v1'
const credentials = z.object({ name: z.string(), password: z.string() })
const role = z.enum(['viewer', 'operator', 'admin'])
const errorStatus = z.enum(['open', 'resolved', 'ignored'])
const LIVE = new Set<Job['state']>(['waiting', 'active', 'delayed', 'retrying', 'blocked'])

function problem(status: number, code: string, message: string) {
  return HttpResponse.json({ code, message }, { status })
}

const restart = (job: Job) => {
  job.state = 'waiting'
  job.attempts = 0
  job.finishedAt = null
  job.startedAt = null
  job.runAt = null
  job.error = ''
  job.createdAt = Date.now()
}

export const DEMO_PASSWORD = 'drainboard-demo'

export function createHandlers(scenario: Scenario): HttpHandler[] {
  const world = scenario.empty ? { queues: [], groups: [] } : buildWorld()
  const sources = scenario.empty ? [] : buildSources()
  const users = buildUsers()
  let schedules = scenario.empty ? [] : buildSchedules()
  let tokens = scenario.empty ? [] : buildTokens()
  const audit = scenario.empty ? [] : buildAudit()
  const names: Record<Role, string> = { admin: 'robin', operator: 'sam', viewer: 'support-team' }
  const me: Me = {
    user: scenario.signedIn ? { name: names[scenario.role], role: scenario.role } : null,
    setupRequired: scenario.setup,
    actions: scenario.actions,
    demo: true,
    version: '0.3.0',
  }

  const findQueue = (source: unknown, name: unknown) =>
    world.queues.find((queue) => queue.source === source && queue.name === name)
  const record = (action: string, target: string, detail = '') => {
    const entry: AuditEntry = {
      id: (audit[0]?.id ?? 0) + 1,
      at: Date.now(),
      actor: me.user?.name ?? '',
      action,
      target,
      detail,
    }
    audit.unshift(entry)
  }
  const blocked = () => {
    if (!me.actions) return problem(403, 'read_only', 'This server is read-only.')
    if (me.user?.role === 'viewer') return problem(403, 'forbidden', 'Your role cannot change jobs.')
    return null
  }

  function apply(source: string, action: Action): ActionResult {
    const queue = findQueue(source, action.queue)
    const result: ActionResult = { affected: 0, ids: [], errors: [], dryRun: false, sample: [], warnings: [] }
    if (!queue) return result
    const each = (run: (job: Job) => void) => {
      for (const id of action.ids ?? []) {
        const job = queue.jobs.find((entry) => entry.id === id)
        if (job) {
          run(job)
          result.affected++
        } else result.errors.push({ id, message: `Job ${id} no longer exists.` })
      }
    }
    const drop = (keep: (job: Job) => boolean) => {
      const kept = queue.jobs.filter(keep)
      result.affected = queue.jobs.length - kept.length
      queue.jobs = kept
    }
    switch (action.type) {
      case 'retry':
        each(restart)
        break
      case 'retry_all':
        for (const job of queue.jobs.filter((entry) => entry.state === 'failed')) {
          restart(job)
          result.affected++
        }
        break
      case 'promote':
        each((job) => {
          job.state = 'waiting'
          job.runAt = null
        })
        break
      case 'cancel':
        each((job) => {
          job.state = 'cancelled'
          job.finishedAt = Date.now()
        })
        break
      case 'edit':
        each((job) => {
          job.data = action.data
        })
        break
      case 'remove': {
        const ids = new Set(action.ids)
        drop((job) => !ids.has(job.id))
        break
      }
      case 'clean':
        drop((job) => job.state !== action.state)
        break
      case 'pause':
      case 'resume':
        queue.paused = action.type === 'pause'
        result.affected = 1
        break
      case 'remove_schedule':
        schedules = schedules.filter(
          (item) => !(item.source === source && item.queue === action.queue && action.ids?.includes(item.id)),
        )
        result.affected = 1
        break
      case 'enqueue': {
        const id = String(1_000_000 + queue.jobs.length)
        queue.jobs.unshift({
          queue: queue.name,
          id,
          name: action.name ?? queue.name,
          state: action.delayMs ? 'delayed' : 'waiting',
          priority: action.priority ?? 0,
          attempts: 0,
          maxAttempts: action.attempts ?? 1,
          createdAt: Date.now(),
          runAt: action.delayMs ? Date.now() + action.delayMs : null,
          startedAt: null,
          finishedAt: null,
          error: '',
          data: action.data,
          result: null,
          options: null,
          progress: null,
          failures: [],
          logs: [],
          worker: '',
          parent: null,
          children: [],
        })
        result.affected = 1
        result.ids = [id]
        break
      }
    }
    record(
      action.type,
      `${source}/${action.queue}`,
      result.affected === 1 ? '1 job' : `${result.affected} jobs`,
    )
    return result
  }

  const groupView = (id: number) => {
    const group = world.groups.find((entry) => entry.id === id)
    return group ? { group, ...toGroup(group, findQueue(group.source, group.queue)) } : null
  }

  const open: HttpHandler[] = [
    http.get(`${PATH}/me`, () => HttpResponse.json(me)),
    http.post(`${PATH}/login`, async ({ request }) => {
      const input = credentials.parse(await request.json())
      const user = users.find((entry) => entry.name === input.name)
      if (!user || input.password !== DEMO_PASSWORD) {
        return problem(401, 'unauthenticated', 'That name and password do not match.')
      }
      me.user = { name: user.name, role: user.role }
      return HttpResponse.json(me)
    }),
    http.post(`${PATH}/setup`, async ({ request }) => {
      const input = credentials.parse(await request.json())
      me.user = { name: input.name, role: 'admin' }
      me.setupRequired = false
      return HttpResponse.json(me)
    }),
    http.post(`${PATH}/logout`, () => {
      me.user = null
      return new HttpResponse(null, { status: 204 })
    }),
  ]

  const guard = http.all(`${PATH}/*`, () =>
    me.user ? undefined : problem(401, 'unauthenticated', 'Sign in to continue.'),
  )

  return [
    ...open,
    guard,
    http.get(`${PATH}/sources`, () => HttpResponse.json(sources)),
    http.get(`${PATH}/problems`, () => HttpResponse.json(buildDiagnosis(world.queues))),
    http.get(`${PATH}/queues`, () => HttpResponse.json(world.queues.map(toQueue))),
    http.get(`${PATH}/queues/:source/:queue/jobs`, ({ params, request }) => {
      const query = new URL(request.url).searchParams
      const queue = findQueue(params.source, params.queue)
      if (!queue) return problem(404, 'not_found', 'This queue does not exist.')
      const state = stateSchema.parse(query.get('state'))
      const search = (query.get('search') ?? '').toLowerCase()
      const offset = Number(query.get('offset') ?? 0)
      const limit = Number(query.get('limit') ?? 50)
      const all = queue.jobs.filter((job) => job.state === state)
      const matching = search
        ? all.filter((job) =>
            `${job.id} ${job.name} ${job.error} ${JSON.stringify(job.data)}`.toLowerCase().includes(search),
          )
        : all
      const page: JobPage = {
        jobs: matching.slice(offset, offset + limit),
        total: matching.length,
        scanned: all.length,
        more: offset + limit < matching.length,
      }
      return HttpResponse.json(page)
    }),
    http.get(`${PATH}/jobs/:source/:queue/:id`, ({ params }) => {
      const job = findQueue(params.source, params.queue)?.jobs.find((entry) => entry.id === params.id)
      return job
        ? HttpResponse.json(job)
        : problem(404, 'not_found', 'This job no longer exists. It may have been cleaned up.')
    }),
    http.get(`${PATH}/search`, ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')
      return HttpResponse.json(
        world.queues.flatMap((queue) =>
          queue.jobs.filter((job) => job.id === id).map((job) => ({ source: queue.source, job })),
        ),
      )
    }),
    http.post<{ source: string }, Action>(
      `${PATH}/actions/:source`,
      async ({ params, request }) =>
        blocked() ?? HttpResponse.json(apply(params.source, await request.json())),
    ),
    http.get(`${PATH}/metrics`, ({ request }) => {
      const query = new URL(request.url).searchParams
      const source = query.get('source')
      const name = query.get('queue')
      const chosen = world.queues.filter(
        (queue) => (!source || queue.source === source) && (!name || queue.name === name),
      )
      return HttpResponse.json(buildMetrics(chosen, z.enum(RANGES).parse(query.get('range') ?? '1h')))
    }),
    http.get(`${PATH}/errors`, ({ request }) => {
      const query = new URL(request.url).searchParams
      const search = (query.get('search') ?? '').toLowerCase()
      const list: ErrorGroup[] = world.groups
        .map((group) => toGroup(group, findQueue(group.source, group.queue)).view)
        .filter(
          (group) =>
            (!query.get('status') || group.status === query.get('status')) &&
            (!query.get('source') || group.source === query.get('source')) &&
            `${group.message} ${group.job} ${group.queue}`.toLowerCase().includes(search),
        )
        .sort((a, b) => b.lastAt - a.lastAt)
      return HttpResponse.json(list)
    }),
    http.get(`${PATH}/errors/:id`, ({ params }) => {
      const found = groupView(Number(params.id))
      if (!found) return problem(404, 'not_found', 'This error does not exist.')
      const detail: ErrorDetail = {
        group: found.view,
        stack: found.stack,
        jobs: found.jobs
          .filter((job) => job.state === 'failed')
          .slice(0, 20)
          .map((job) => ({ id: job.id, at: job.finishedAt ?? Date.now(), message: job.error })),
      }
      return HttpResponse.json(detail)
    }),
    http.patch(`${PATH}/errors/:id`, async ({ params, request }) => {
      const found = groupView(Number(params.id))
      if (!found) return problem(404, 'not_found', 'This error does not exist.')
      const { status } = z.object({ status: errorStatus }).parse(await request.json())
      found.group.status = status
      return HttpResponse.json({ ...found.view, status })
    }),
    http.post(`${PATH}/errors/:id/retry`, ({ params }) => {
      const denied = blocked()
      if (denied) return denied
      const found = groupView(Number(params.id))
      if (!found) return problem(404, 'not_found', 'This error does not exist.')
      const failed = found.jobs.filter((job) => !LIVE.has(job.state))
      failed.forEach(restart)
      return HttpResponse.json({
        affected: failed.length,
        ids: [],
        errors: [],
        dryRun: false,
        sample: [],
        warnings: [],
      })
    }),
    http.get(`${PATH}/schedules`, () => HttpResponse.json(schedules)),
    http.get(`${PATH}/users`, () => HttpResponse.json(users)),
    http.post(`${PATH}/users`, async ({ request }) => {
      const input = z.object({ name: z.string(), role }).parse(await request.json())
      if (users.some((user) => user.name === input.name))
        return problem(409, 'conflict', 'That name is taken.')
      const user = { id: users.length + 10, createdAt: Date.now(), ...input }
      users.push(user)
      return HttpResponse.json(user, { status: 201 })
    }),
    http.patch(`${PATH}/users/:id`, async ({ params, request }) => {
      const user = users.find((entry) => entry.id === Number(params.id))
      if (!user) return problem(404, 'not_found', 'This user does not exist.')
      user.role = z.object({ role }).parse(await request.json()).role
      return HttpResponse.json(user)
    }),
    http.delete(`${PATH}/users/:id`, ({ params }) => {
      users.splice(
        users.findIndex((entry) => entry.id === Number(params.id)),
        1,
      )
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${PATH}/tokens`, () => HttpResponse.json(tokens)),
    http.post(`${PATH}/tokens`, async ({ request }) => {
      const input = z.object({ name: z.string(), role }).parse(await request.json())
      const token = { id: Date.now(), createdAt: Date.now(), usedAt: null, ...input }
      tokens = [token, ...tokens]
      return HttpResponse.json({ token, secret: 'drb_mock_7f3a9c51e2d84b06a1f7' }, { status: 201 })
    }),
    http.delete(`${PATH}/tokens/:id`, ({ params }) => {
      tokens = tokens.filter((token) => token.id !== Number(params.id))
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${PATH}/audit`, ({ request }) => {
      const before = Number(new URL(request.url).searchParams.get('before') ?? Number.MAX_SAFE_INTEGER)
      return HttpResponse.json(audit.filter((entry) => entry.id < before).slice(0, 50))
    }),
  ]
}

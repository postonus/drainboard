import type {
  AuditEntry,
  Counts,
  Diagnosis,
  ErrorGroup,
  Job,
  Metrics,
  Queue,
  Range,
  Schedule,
  Source,
  State,
  Token,
  User,
} from '@/lib/api'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const ALL_ACTIONS: Source['actions'] = [
  'retry',
  'promote',
  'remove',
  'edit',
  'enqueue',
  'pause',
  'resume',
  'retry_all',
  'clean',
  'remove_schedule',
]

type Fault = { job: string; message: string; frame: string; share: number; varies?: (id: string) => string }
type Plan = {
  source: string
  name: string
  id: (index: number) => string
  jobs: string[]
  data: (index: number, job: string) => unknown
  perMinute: number
  runMs: number
  counts: Partial<Counts>
  oldestWait?: number
  paused?: boolean
  workers?: number
  attempts?: number
  faults?: Fault[]
  failedWithin?: number
}

const numeric = (start: number) => (index: number) => String(start - index)
const uuid = (seed: string) => (index: number) => {
  const tail = (index * 7919 + 104729).toString(16).padStart(12, '0')
  return `0193f${seed}-4b1c-7d0e-9a2f-${tail}`
}
const CITIES = ['Lisbon', 'Osaka', 'Tampere', 'Oaxaca', 'Leeds']
const pick = <T>(list: readonly T[], index: number): T => {
  const item = list[index % list.length]
  if (item === undefined) throw new Error('Cannot pick from an empty list')
  return item
}

const PLANS: Plan[] = [
  {
    source: 'shop',
    name: 'payments',
    id: numeric(918_442),
    jobs: ['charge-card', 'refund-order', 'sync-payout'],
    data: (index, job) => ({
      orderId: `ord_${88_120 - index}`,
      amount: 1_900 + ((index * 733) % 24_000),
      currency: pick(['EUR', 'USD', 'GBP'], index),
      reason: job === 'refund-order' ? 'customer_request' : undefined,
      customer: { id: `cus_${4_410 + index}`, country: pick(['PT', 'JP', 'FI', 'MX', 'GB'], index) },
    }),
    perMinute: 38,
    runMs: 640,
    counts: { waiting: 212, active: 12, delayed: 30, retrying: 46, completed: 1_000, failed: 184 },
    oldestWait: 2 * MINUTE,
    attempts: 5,
    failedWithin: 3 * HOUR,
    faults: [
      {
        job: 'charge-card',
        message: 'Card processor answered 503 Service Unavailable',
        frame: 'chargeCard (/app/src/payments/charge.ts:84:13)',
        share: 0.72,
      },
      {
        job: 'refund-order',
        message: 'Refund amount is larger than the captured amount',
        frame: 'refundOrder (/app/src/payments/refund.ts:41:11)',
        share: 0.28,
        varies: (id) => `Refund amount is larger than the captured amount for job ${id}`,
      },
    ],
  },
  {
    source: 'shop',
    name: 'emails',
    id: numeric(4_204_118),
    jobs: ['order-confirmation', 'password-reset', 'shipping-update'],
    data: (index, job) => ({
      template: job,
      to: '[redacted]',
      locale: pick(['en', 'pt', 'ja', 'fi'], index),
      orderId: `ord_${88_400 - index}`,
    }),
    perMinute: 122,
    runMs: 180,
    counts: { waiting: 31, active: 20, delayed: 640, completed: 1_000, failed: 23 },
    oldestWait: 9_000,
    attempts: 3,
    faults: [
      {
        job: 'shipping-update',
        message: 'Template shipping-update is missing the variable trackingUrl',
        frame: 'renderTemplate (/app/src/email/render.ts:27:9)',
        share: 1,
      },
    ],
  },
  {
    source: 'shop',
    name: 'image-resize',
    id: numeric(77_310),
    jobs: ['make-thumbnails'],
    data: (index) => ({ assetId: `img_${9_900 + index}`, sizes: [320, 640, 1280], format: 'avif' }),
    perMinute: 9,
    runMs: 4_200,
    counts: { waiting: 1_480, active: 4, completed: 1_000, failed: 6 },
    oldestWait: 47 * MINUTE,
    faults: [
      {
        job: 'make-thumbnails',
        message: 'Input buffer contains unsupported image format',
        frame: 'Sharp.toBuffer (/app/node_modules/sharp/lib/output.js:163:17)',
        share: 1,
      },
    ],
  },
  {
    source: 'shop',
    name: 'inventory-sync',
    id: numeric(51_208),
    jobs: ['pull-stock', 'push-stock'],
    data: (index) => ({ warehouse: pick(CITIES, index), page: index + 1 }),
    perMinute: 14,
    runMs: 950,
    counts: { waiting: 324, delayed: 12, completed: 1_000 },
    oldestWait: 3 * HOUR,
    paused: true,
  },
  {
    source: 'shop',
    name: 'webhooks',
    id: numeric(660_931),
    jobs: ['deliver-webhook'],
    data: (index) => ({
      event: pick(['order.created', 'order.paid', 'order.shipped'], index),
      url: `https://hooks.example.com/shops/${300 + (index % 40)}/a-long-path-that-some-customers-really-do-configure/v2/incoming`,
      deliveryId: `whd_${72_000 + index}`,
    }),
    perMinute: 66,
    runMs: 410,
    counts: { waiting: 18, active: 9, retrying: 118, completed: 1_000, failed: 61 },
    oldestWait: 4_000,
    attempts: 8,
    faults: [
      {
        job: 'deliver-webhook',
        message:
          'Endpoint answered 410 Gone: https://hooks.example.com/shops/312/a-long-path-that-some-customers-really-do-configure/v2/incoming',
        frame: 'deliver (/app/src/webhooks/deliver.ts:58:15)',
        share: 0.8,
      },
      {
        job: 'deliver-webhook',
        message: 'getaddrinfo ENOTFOUND hooks.example.com',
        frame: 'GetAddrInfoReqWrap.onlookupall [as oncomplete] (node:dns:122:26)',
        share: 0.2,
      },
    ],
  },
  {
    source: 'shop',
    name: 'search-index',
    id: numeric(302_551),
    jobs: ['index-product'],
    data: (index) => ({ productId: `prd_${1_200 + index}` }),
    perMinute: 48,
    runMs: 95,
    counts: { waiting: 6, active: 3, completed: 1_000 },
    oldestWait: 2_000,
  },
  {
    source: 'reports',
    name: 'monthly-statements',
    id: uuid('a10'),
    jobs: ['monthly-statements'],
    data: (index) => ({ accountId: 5_000 + index, month: '2026-11' }),
    perMinute: 5,
    runMs: 21_000,
    workers: 0,
    counts: { waiting: 88, active: 2, blocked: 340, completed: 912, failed: 4, cancelled: 17 },
    oldestWait: 4 * MINUTE,
    faults: [
      {
        job: 'monthly-statements',
        message: 'canceling statement due to statement timeout',
        frame: 'Parser.parseErrorMessage (/srv/node_modules/pg-protocol/dist/parser.js:285:98)',
        share: 1,
      },
    ],
  },
  {
    source: 'reports',
    name: 'warehouse-export',
    id: uuid('b27'),
    jobs: ['warehouse-export'],
    data: (index) => ({
      table: pick(['orders', 'refunds', 'sessions'], index),
      day: `2026-12-${10 + (index % 20)}`,
    }),
    perMinute: 1,
    runMs: 96_000,
    counts: { waiting: 3, active: 1, retrying: 2, completed: 420, failed: 1 },
    oldestWait: MINUTE,
    faults: [
      {
        job: 'warehouse-export',
        message: 'Bucket quota exceeded',
        frame: 'uploadPart (/srv/src/export/upload.ts:112:19)',
        share: 1,
      },
    ],
  },
  {
    source: 'reports',
    name: 'usage-rollup',
    id: uuid('c33'),
    jobs: ['usage-rollup'],
    data: (index) => ({ hour: index }),
    perMinute: 2,
    runMs: 7_800,
    counts: { active: 1, delayed: 1, completed: 700 },
  },
  {
    source: 'media-workers',
    name: 'transcode',
    id: (index) => `tc-${20_440 - index}`,
    jobs: ['transcode-720p', 'transcode-1080p'],
    data: (index) => ({ videoId: `vid_${640 + index}`, codec: 'av1', seconds: 40 + ((index * 37) % 900) }),
    perMinute: 3,
    runMs: 142_000,
    counts: { waiting: 41, active: 8, completed: 380, failed: 9 },
    oldestWait: 3 * MINUTE,
    faults: [
      {
        job: 'transcode-1080p',
        message: 'ffmpeg exited with code 137',
        frame: 'worker.transcode (/opt/worker/transcode.py:203)',
        share: 1,
      },
    ],
  },
  {
    source: 'media-workers',
    name: 'captions',
    id: (index) => `cap-${8_120 - index}`,
    jobs: ['generate-captions'],
    data: (index) => ({ videoId: `vid_${640 + index}`, language: pick(['en', 'pt', 'ja'], index) }),
    perMinute: 2,
    runMs: 38_000,
    counts: { waiting: 2, active: 2, completed: 240 },
    oldestWait: 20_000,
  },
]

export const emptyCounts = (): Counts => ({
  waiting: 0,
  active: 0,
  delayed: 0,
  retrying: 0,
  blocked: 0,
  completed: 0,
  failed: 0,
  cancelled: 0,
})

export type MockQueue = {
  source: string
  name: string
  paused: boolean
  workers: number
  perMinute: number
  runMs: number
  jobs: Job[]
}
export type MockGroup = Omit<ErrorGroup, 'count' | 'spark' | 'firstAt' | 'lastAt'> & {
  frame: string
  jobIds: Set<string>
}

const stack = (message: string, frame: string) =>
  [
    `Error: ${message}`,
    `    at ${frame}`,
    `    at async Worker.processJob (/app/node_modules/bullmq/dist/cjs/classes/worker.js:512:28)`,
    `    at async Worker.retryIfFailed (/app/node_modules/bullmq/dist/cjs/classes/worker.js:741:24)`,
  ].join('\n')

function buildJob(
  plan: Plan,
  state: State,
  index: number,
  offset: number,
  now: number,
  fault: Fault | undefined,
): Job {
  const name = fault?.job ?? pick(plan.jobs, index)
  const id = plan.id(offset + index)
  const total = plan.counts[state] ?? 1
  const finished = state === 'completed' || state === 'failed' || state === 'cancelled'
  const span = state === 'failed' ? (plan.failedWithin ?? 20 * HOUR) : (total / plan.perMinute) * MINUTE
  const jitter = 0.75 + ((index * 31) % 50) / 100
  const finishedAt = finished ? Math.round(now - 14_000 - plan.runMs * 9 - (span * index) / total) : null
  const run = Math.round(plan.runMs * jitter)
  const startedAt =
    finishedAt !== null ? finishedAt - run : state === 'active' ? now - Math.round(run * 0.6) : null
  const maxAttempts = plan.attempts ?? 1
  const attempts =
    state === 'failed'
      ? maxAttempts
      : state === 'retrying'
        ? 1 + (index % Math.max(1, maxAttempts - 1))
        : finished || state === 'active'
          ? 1
          : 0
  const createdAt =
    startedAt !== null
      ? startedAt - 3_000 - ((index * 977) % 20_000)
      : now - Math.round((plan.oldestWait ?? MINUTE) * (1 - index / Math.max(total, 1)))
  const error = fault ? (fault.varies?.(id) ?? fault.message) : ''
  const failures = fault
    ? Array.from({ length: attempts }, (_, at) => ({
        at: (finishedAt ?? now) - (attempts - 1 - at) * 25_000,
        attempt: at + 1,
        message: error,
        stack: stack(error, fault.frame),
      }))
    : []
  return {
    queue: plan.name,
    id,
    name,
    state,
    priority: 0,
    attempts,
    maxAttempts,
    createdAt: failures[0] ? Math.min(createdAt, failures[0].at - 4_000) : createdAt,
    runAt: state === 'delayed' || state === 'retrying' ? now + 20_000 + index * 17_000 : null,
    startedAt,
    finishedAt,
    error,
    data: plan.data(index, name),
    result: state === 'completed' ? { ok: true, tookMs: run } : null,
    options: { attempts: maxAttempts, backoff: { type: 'exponential', delay: 5_000 } },
    progress: state === 'active' ? 10 + ((index * 23) % 80) : null,
    failures,
    logs:
      attempts > 0
        ? [
            `Picked up ${name} ${id}`,
            'Loaded the record',
            ...failures.map((failure) => `Attempt ${failure.attempt}: ${failure.message}`),
          ]
        : [],
    worker: attempts > 0 ? `worker-${1 + (index % 4)}` : '',
    parent: null,
    children: [],
  }
}

const STATES: State[] = [
  'waiting',
  'active',
  'delayed',
  'retrying',
  'blocked',
  'failed',
  'cancelled',
  'completed',
]

function faultFor(plan: Plan, state: State, index: number) {
  if (state !== 'failed' && state !== 'retrying') return undefined
  const roll = ((index * 37) % 100) / 100
  let edge = 0
  return plan.faults?.find((fault) => {
    edge += fault.share
    return roll < edge
  })
}

export function buildWorld(now = Date.now()) {
  const queues: MockQueue[] = []
  const groups: MockGroup[] = []
  for (const plan of PLANS) {
    const jobs: Job[] = []
    for (const state of STATES) {
      const offset = jobs.length
      for (let index = 0; index < (plan.counts[state] ?? 0); index++) {
        jobs.push(buildJob(plan, state, index, offset, now, faultFor(plan, state, index)))
      }
    }
    queues.push({
      source: plan.source,
      name: plan.name,
      paused: plan.paused ?? false,
      workers: plan.workers ?? 4,
      perMinute: plan.perMinute,
      runMs: plan.runMs,
      jobs,
    })
    for (const fault of plan.faults ?? []) {
      groups.push({
        id: groups.length + 1,
        source: plan.source,
        queue: plan.name,
        job: fault.job,
        message: fault.message,
        status: fault.message.startsWith('Bucket')
          ? 'resolved'
          : fault.message.startsWith('getaddrinfo')
            ? 'ignored'
            : 'open',
        frame: fault.frame,
        jobIds: new Set(
          jobs
            .filter((job) => job.state === 'failed' && job.failures[0]?.stack.includes(fault.frame))
            .map((job) => job.id),
        ),
      })
    }
  }

  const statements = queues.find((queue) => queue.name === 'monthly-statements')
  const exports = queues.find((queue) => queue.name === 'warehouse-export')
  const parent = exports?.jobs.find((job) => job.state === 'active')
  const children = statements?.jobs.filter((job) => job.state === 'failed') ?? []
  if (parent) {
    parent.children = children.map(({ queue, id, state, name }) => ({ queue, id, state, name }))
    for (const child of children)
      child.parent = { queue: parent.queue, id: parent.id, state: parent.state, name: parent.name }
  }
  return { queues, groups }
}

export const buildSources = (now = Date.now()): Source[] => [
  {
    name: 'shop',
    kind: 'bullmq',
    version: '5.71.0',
    healthy: true,
    states: ['waiting', 'active', 'delayed', 'retrying', 'blocked', 'completed', 'failed'],
    actions: ALL_ACTIONS,
    schedules: true,
    error: '',
    note: '',
    seenAt: now,
  },
  {
    name: 'reports',
    kind: 'pgboss',
    version: '12.5.0',
    healthy: true,
    states: STATES,
    actions: ['retry', 'promote', 'cancel', 'remove', 'enqueue', 'retry_all', 'clean', 'remove_schedule'],
    schedules: true,
    error: '',
    note: '',
    seenAt: now,
  },
  {
    name: 'media-workers',
    kind: 'http',
    version: '1',
    healthy: true,
    states: ['waiting', 'active', 'completed', 'failed'],
    actions: ['retry', 'remove'],
    schedules: false,
    error: '',
    note: '',
    seenAt: now,
  },
  {
    name: 'legacy-crm',
    kind: 'bullmq',
    version: '',
    healthy: false,
    states: ['waiting', 'active', 'delayed', 'retrying', 'blocked', 'completed', 'failed'],
    actions: ALL_ACTIONS,
    schedules: true,
    error: 'Connection refused by 10.0.4.17:6379',
    note: '',
    seenAt: now - 42 * MINUTE,
  },
]

export const buildSchedules = (now = Date.now()): Schedule[] => [
  {
    source: 'shop',
    queue: 'inventory-sync',
    id: 'pull-stock:5m',
    name: 'pull-stock',
    pattern: '',
    everyMs: 5 * MINUTE,
    zone: '',
    nextRun: now + 2 * MINUTE,
    lastRun: now - 3 * MINUTE,
    data: { page: 1 },
  },
  {
    source: 'shop',
    queue: 'emails',
    id: 'weekly-digest',
    name: 'weekly-digest',
    pattern: '0 9 * * 1',
    everyMs: 0,
    zone: 'Europe/Lisbon',
    nextRun: now + 4 * DAY,
    lastRun: now - 3 * DAY,
    data: {},
  },
  {
    source: 'reports',
    queue: 'usage-rollup',
    id: 'usage-rollup',
    name: 'usage-rollup',
    pattern: '5 * * * *',
    everyMs: 0,
    zone: 'UTC',
    nextRun: now + 21 * MINUTE,
    lastRun: now - 39 * MINUTE,
    data: {},
  },
  {
    source: 'reports',
    queue: 'monthly-statements',
    id: 'monthly-statements',
    name: 'monthly-statements',
    pattern: '0 2 1 * *',
    everyMs: 0,
    zone: 'UTC',
    nextRun: now + 9 * DAY,
    lastRun: null,
    data: {},
  },
]

export const buildUsers = (now = Date.now()): User[] => [
  { id: 1, name: 'robin', role: 'admin', createdAt: now - 61 * DAY },
  { id: 2, name: 'sam', role: 'operator', createdAt: now - 40 * DAY },
  { id: 3, name: 'support-team', role: 'viewer', createdAt: now - 12 * DAY },
]

export const buildTokens = (now = Date.now()): Token[] => [
  { id: 1, name: 'coding agent', role: 'operator', createdAt: now - 20 * DAY, usedAt: now - 6 * MINUTE },
  { id: 2, name: 'status page', role: 'viewer', createdAt: now - 33 * DAY, usedAt: null },
]

export const buildAudit = (now = Date.now()): AuditEntry[] =>
  Array.from({ length: 70 }, (_, index) => {
    const [actor, action, target, detail] = pick(
      [
        ['sam', 'retry_all', 'shop/payments', '41 jobs'],
        ['robin', 'pause', 'shop/inventory-sync', ''],
        ['coding agent', 'resolve_error', 'Bucket quota exceeded', ''],
        ['sam', 'edit', 'shop/payments/918107', ''],
        ['robin', 'create_token', 'status page', 'viewer'],
      ] as const,
      index,
    )
    return { id: 70 - index, at: now - index * 47 * MINUTE - 11 * MINUTE, actor, action, target, detail }
  })

const RANGE: Record<Range, { step: number; count: number }> = {
  '1h': { step: MINUTE, count: 60 },
  '6h': { step: 5 * MINUTE, count: 72 },
  '24h': { step: 15 * MINUTE, count: 96 },
  '7d': { step: 2 * HOUR, count: 84 },
  '30d': { step: 6 * HOUR, count: 120 },
}

const wave = (at: number, seed: number) =>
  1 +
  0.22 * Math.sin(at / (11 * MINUTE) + seed) +
  0.12 * Math.sin(at / (3.7 * MINUTE) + seed * 2) +
  0.25 * Math.sin((at / DAY) * 2 * Math.PI)

export function buildMetrics(queues: MockQueue[], range: Range, now = Date.now()): Metrics {
  const { step, count } = RANGE[range]
  const end = Math.floor(now / step) * step + step
  const start = end - count * step
  const failures = Array.from({ length: count }, () => 0)
  for (const queue of queues) {
    for (const job of queue.jobs) {
      if (job.state !== 'failed' || job.finishedAt === null || job.finishedAt < start) continue
      const bucket = Math.floor((job.finishedAt - start) / step)
      failures[bucket] = (failures[bucket] ?? 0) + 1
    }
  }
  const depth = { waiting: 0, active: 0, delayed: 0 }
  for (const queue of queues) {
    for (const job of queue.jobs) {
      if (job.state === 'waiting' || job.state === 'active' || job.state === 'delayed') depth[job.state]++
    }
  }
  const slowest = Math.max(0, ...queues.map((queue) => queue.runMs))
  const points = failures.map((failed, index) => {
    const at = start + index * step
    const fraction = Math.min(1, (now - at) / step)
    const completed = queues.reduce(
      (sum, queue, seed) =>
        sum +
        (queue.paused && now - at < 3 * HOUR
          ? 0
          : Math.round((queue.perMinute * step * fraction * wave(at, seed)) / MINUTE)),
      0,
    )
    const swing = wave(at, 5)
    return {
      at,
      completed,
      failed,
      retried: failed * 2,
      runP50: completed > 0 ? Math.round(slowest * 0.7 * swing) : null,
      runP95: completed > 0 ? Math.round(slowest * 1.25 * swing) : null,
      waitP95: completed > 0 ? Math.round(slowest * 2.4 * swing * swing) : null,
      waiting: Math.round(depth.waiting * (0.5 + (0.5 * (index + 1)) / count) * wave(at, 2)),
      active: Math.round(depth.active * wave(at, 3)),
      delayed: Math.round(depth.delayed * wave(at, 4)),
    }
  })
  const sum = (key: 'completed' | 'failed' | 'retried') =>
    points.reduce((total, point) => total + point[key], 0)
  const completed = sum('completed')
  return {
    stepMs: step,
    points,
    totals: {
      completed,
      failed: sum('failed'),
      retried: sum('retried'),
      runP95: completed > 0 ? Math.round(slowest * 1.25) : null,
      waitP95: completed > 0 ? Math.round(slowest * 2.4) : null,
    },
  }
}

export function toQueue(queue: MockQueue): Queue {
  const counts = emptyCounts()
  let oldestWaiting: number | null = null
  for (const job of queue.jobs) {
    counts[job.state]++
    if (job.state === 'waiting' && job.createdAt !== null)
      oldestWaiting = Math.min(oldestWaiting ?? job.createdAt, job.createdAt)
  }
  const { points, totals } = buildMetrics([queue], '1h')
  const spark = Array.from({ length: 12 }, (_, index) =>
    points.slice(index * 5, index * 5 + 5).reduce((sum, point) => sum + point.completed + point.failed, 0),
  )
  return {
    source: queue.source,
    name: queue.name,
    paused: queue.paused,
    counts,
    oldestWaiting,
    workers: queue.workers,
    oldestDue: null,
    lastActivity: Date.now(),
    recent: { completed: totals.completed, failed: totals.failed, runP95: totals.runP95, spark },
  }
}

export function buildDiagnosis(queues: MockQueue[]): Diagnosis {
  const problems = queues.map(toQueue).flatMap((queue): Diagnosis['problems'] => {
    if (queue.counts.waiting === 0 || (!queue.paused && queue.workers !== 0)) return []
    return [
      {
        kind: queue.paused ? 'paused' : 'no_worker',
        source: queue.source,
        queue: queue.name,
        cause: queue.paused
          ? `The queue is paused with ${queue.counts.waiting} jobs waiting.`
          : 'Jobs are ready to run, but no worker is connected.',
        evidence: {
          waiting: queue.counts.waiting,
          delayed: queue.counts.delayed,
          failed: queue.counts.failed,
          workers: queue.workers,
          oldestWaiting: queue.oldestWaiting,
          oldestDue: queue.oldestDue,
          lastActivity: queue.lastActivity,
          errorId: null,
          failures: 0,
          firstFailure: null,
          lastFailure: null,
        },
        jobs: [],
        advice: queue.paused
          ? 'Somebody paused it. Ask them before you resume it.'
          : 'Start or redeploy the worker for this queue.',
        fix: 'person',
        action: queue.paused ? { type: 'resume', queue: queue.name, ids: [] } : null,
      },
    ]
  })
  return { checked: queues.length, problems }
}

export function toGroup(group: MockGroup, queue: MockQueue | undefined, now = Date.now()) {
  const jobs = (queue?.jobs ?? []).filter((job) => group.jobIds.has(job.id))
  const times = jobs.flatMap((job) => (job.failures.at(-1)?.at ? [job.failures.at(-1)?.at ?? 0] : []))
  const spark = Array.from({ length: 24 }, () => 0)
  for (const at of times) {
    const hour = 23 - Math.floor((now - at) / HOUR)
    if (hour >= 0) spark[hour] = (spark[hour] ?? 0) + 1
  }
  const { jobIds, frame, ...rest } = group
  const view: ErrorGroup = {
    ...rest,
    count: jobIds.size,
    firstAt: Math.min(now, ...times),
    lastAt: times.length > 0 ? Math.max(...times) : now,
    spark,
  }
  return { view, stack: stack(group.message, frame), jobs }
}

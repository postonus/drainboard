import assert from 'node:assert/strict'
import test from 'node:test'
import { Queue, Worker } from 'bullmq6'
import { Redis } from 'ioredis'
import { as, connect, REDIS, startWithAdmin, until } from './server.mjs'

const HOUR = 3_600_000
const MONTH = 30 * 24 * HOUR

test('an agent with a token finds what broke in six queues, and can only fix what is safe', async (t) => {
  const prefix = `t${process.pid}d`
  const connection = new Redis(REDIS, { maxRetriesPerRequest: null })
  const open = []
  const queue = (name) => {
    const made = new Queue(name, { connection, prefix })
    open.push(made)
    return made
  }
  const work = (name, handler) => {
    const own = connection.duplicate()
    const worker = new Worker(name, handler, { connection: own, prefix, drainDelay: 1 })
    worker.on('error', () => {})
    open.push({ close: async () => (await worker.close(true), own.disconnect()) })
    return worker
  }
  t.after(async () => {
    for (const one of open.reverse()) await one.close()
    const keys = await connection.keys(`${prefix}:*`)
    if (keys.length) await connection.del(keys)
    connection.disconnect()
  })

  const ago = (ms) => Date.now() - ms

  const healthy = queue('healthy')
  work('healthy', async () => 'ok')
  await healthy.add('fine', {})
  await healthy.add('tomorrow', {}, { delay: 24 * HOUR })

  const unstaffed = queue('unstaffed')
  const { id: stranded } = await unstaffed.add('send', {}, { timestamp: ago(HOUR) })

  const sorting = queue('sorting')
  work('sorting', async (job) => {
    if (job.name === 'odd') throw new Error('Odd one out')
  })
  await sorting.add('odd', {})

  const promoted = queue('promoted')
  await promoted.add('later', {}, { timestamp: ago(HOUR), delay: HOUR - 1000 })
  await promoted.promoteJobs()

  const paused = queue('paused')
  work('paused', async () => 'ok')
  await paused.pause()
  await paused.add('send', {}, { timestamp: ago(HOUR) })

  const flaky = queue('flaky')
  work('flaky', async (job) => {
    if (job.name === 'send') throw new Error(`User ${job.data.n} has no plan`)
  })
  for (let n = 1; n <= 4; n++) await flaky.add('send', { n })

  const overdue = queue('overdue')
  const late = await overdue.add('later', {}, { delay: 2 * HOUR })
  await connection.zadd(`${prefix}:overdue:delayed`, ago(HOUR) * 4096, late.id)
  const stalled = connection.duplicate({ connectionName: `${prefix}:${Buffer.from('overdue').toString('base64')}` })
  open.push({ close: async () => stalled.disconnect() })
  await stalled.ping()

  const abandoned = queue('abandoned')
  const old = await abandoned.add('trigger_sequence', { apiKey: 'k' }, { timestamp: ago(9 * MONTH) })
  await connection.lrem(`${prefix}:abandoned:wait`, 1, old.id)
  await connection.hset(`${prefix}:abandoned:${old.id}`, { failedReason: 'relation email_sequence does not exist', finishedOn: ago(9 * MONTH), atm: 3 })
  await connection.zadd(`${prefix}:abandoned:failed`, ago(9 * MONTH), old.id)
  await connection.del(`${prefix}:abandoned:events`)
  await connection.xadd(`${prefix}:abandoned:events`, `${ago(9 * MONTH)}-0`, 'event', 'drained')

  const server = await startWithAdmin(t, ['--source', `main=bullmq+${REDIS}?prefix=${prefix}`, '--allow-actions'])
  const call = await connect(t, server.origin, { authorization: `Bearer ${server.operator}` })
  const problems = await until('every problem', async () => {
    const { problems } = await call('diagnose')
    return problems.length >= 6 && problems
  })

  assert.deepEqual(
    Object.fromEntries(problems.map((problem) => [problem.queue, [problem.kind, problem.fix]])),
    {
      unstaffed: ['no_worker', 'person'],
      paused: ['paused', 'person'],
      flaky: ['repeated_error', 'code'],
      sorting: ['failing', 'code'],
      overdue: ['overdue', 'person'],
      abandoned: ['abandoned', 'person'],
    },
  )
  const about = (name) => problems.find((problem) => problem.queue === name)
  assert.deepEqual(about('unstaffed').jobs, [stranded])
  assert.equal(about('unstaffed').evidence.workers, 0)
  assert.deepEqual(about('overdue').jobs, [late.id])
  assert.equal(about('flaky').evidence.failures, 4)
  assert.deepEqual(about('paused').action, { type: 'resume', queue: 'paused', ids: [] })
  assert.equal(about('abandoned').evidence.failed, 1)
  assert.deepEqual(about('abandoned').jobs, [old.id])
  for (const { action } of problems) assert.ok(!action || !['retry', 'retry_all', 'clean', 'remove'].includes(action.type))

  const [kept] = await call('list_errors', { queue: 'abandoned' })
  assert.deepEqual([kept.message, kept.count, kept.job], ['relation email_sequence does not exist', 1, 'trigger_sequence'])

  const shown = await as(server, server.viewer).get('/problems')
  assert.deepEqual(shown.problems.map(({ kind, queue }) => [kind, queue]), problems.map(({ kind, queue }) => [kind, queue]))

  const rehearse = (queue, action) => call('run_action', { source: 'main', queue, dryRun: true, ...action })
  const retry = await rehearse('abandoned', { type: 'retry_all' })
  assert.deepEqual([retry.dryRun, retry.affected, retry.sample], [true, 1, [old.id]])
  assert.match(retry.warnings[0], /No worker/)
  const clean = await rehearse('abandoned', { type: 'clean', state: 'failed' })
  assert.equal(clean.affected, 1)
  const mixed = await rehearse('flaky', { type: 'retry', ids: ['1', 'nope'] })
  assert.deepEqual([mixed.affected, mixed.errors.map((error) => error.id)], [1, ['nope']])
  assert.equal((await rehearse('paused', { type: 'resume' })).affected, 1)
  assert.equal((await rehearse('healthy', { type: 'resume' })).affected, 0)
  assert.equal((await rehearse('healthy', { type: 'enqueue', name: 'x', data: {} })).affected, 1)
  assert.equal(await abandoned.getFailedCount(), 1)
  assert.equal(await paused.isPaused(), true)
  assert.equal(await flaky.getFailedCount(), 4)

  const again = await call('retry_error', { id: about('flaky').evidence.errorId, dryRun: true })
  assert.deepEqual([again.dryRun, again.affected], [true, 4])

  const refused = await call('run_action', { source: 'main', queue: 'abandoned', type: 'clean', state: 'failed' })
  assert.match(refused.failed, /person/)
  const byToken = await server.call('POST', '/actions/main', { token: server.admin, body: { type: 'remove', queue: 'abandoned', ids: [old.id] } })
  assert.equal(byToken.status, 403)
  assert.equal(await abandoned.getFailedCount(), 1)
  const byPerson = await server.call('POST', '/actions/main', { cookie: server.cookie, body: { type: 'clean', queue: 'abandoned', state: 'failed' } })
  assert.equal(byPerson.body.affected, 1)
})

test('a passing outage is safe to retry only after the queue works again', async (t) => {
  const prefix = `t${process.pid}o`
  const connection = new Redis(REDIS, { maxRetriesPerRequest: null })
  const own = connection.duplicate()
  const queue = new Queue('hooks', { connection, prefix })
  const worker = new Worker('hooks', async () => 'ok', { connection: own, prefix, drainDelay: 1 })
  worker.on('error', () => {})
  t.after(async () => {
    await worker.close(true)
    await queue.close()
    const keys = await connection.keys(`${prefix}:*`)
    if (keys.length) await connection.del(keys)
    connection.disconnect()
    own.disconnect()
  })
  await queue.pause()
  const at = Date.now() - HOUR
  const ids = []
  for (let n = 0; n < 3; n++) {
    const { id } = await queue.add('deliver', {}, { timestamp: at })
    await connection.lrem(`${prefix}:hooks:wait`, 1, id)
    await connection.lrem(`${prefix}:hooks:paused`, 1, id)
    await connection.hset(`${prefix}:hooks:${id}`, { failedReason: 'connect ETIMEDOUT 10.0.0.1:443', finishedOn: at, atm: 3 })
    await connection.zadd(`${prefix}:hooks:failed`, at, id)
    ids.push(id)
  }
  await queue.resume()

  const server = await startWithAdmin(t, ['--source', `main=bullmq+${REDIS}?prefix=${prefix}`, '--allow-actions'])
  const call = await connect(t, server.origin, { authorization: `Bearer ${server.operator}` })
  const problem = async () => (await call('diagnose')).problems[0]
  assert.equal((await until('the error', problem)).fix, 'code')

  await queue.add('deliver', {})
  const safe = await until('a success after the outage', async () => {
    const found = await problem()
    return found.fix === 'safe' && found
  })
  assert.deepEqual([safe.action.type, safe.action.ids.toSorted()], ['retry', ids.toSorted()])
  assert.equal((await call('run_action', { source: 'main', ...safe.action })).affected, 3)
  await until('the retried jobs to finish', async () => (await queue.getCompletedCount()) === 4)
})

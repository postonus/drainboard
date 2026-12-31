import assert from 'node:assert/strict'
import test from 'node:test'
import * as five from 'bullmq5'
import * as six from 'bullmq6'
import { Redis } from 'ioredis'
import { as, REDIS, startWithAdmin, until } from './server.mjs'

for (const [label, bull] of [['BullMQ 5', five], ['BullMQ 6', six]]) {
  test(`${label}: an operator finds, fixes and controls real jobs`, async (t) => {
    const prefix = `t${process.pid}${label.at(-1)}`
    const connection = new Redis(REDIS, { maxRetriesPerRequest: null })
    const blocking = connection.duplicate()
    const queue = new bull.Queue('mail', { connection, prefix })
    const seen = []
    let healthy = false
    const worker = new bull.Worker(
      'mail',
      async (job) => {
        if (!healthy && job.name === 'send') throw new Error(`Mailbox ${job.data.n} is full`)
        seen.push({ id: job.id, name: job.name, data: job.data, priority: job.opts.priority })
        await job.log(`sent ${job.id}`)
        return { sent: true }
      },
      { connection: blocking, prefix, drainDelay: 1 },
    )
    worker.on('error', () => {})
    t.after(async () => {
      await worker.close(true)
      await queue.close()
      const keys = await connection.keys(`${prefix}:*`)
      if (keys.length) await connection.del(keys)
      connection.disconnect()
      blocking.disconnect()
    })
    for (let n = 1; n <= 6; n++) await queue.add('send', { n, apiKey: `key-${n}`, to: 'ada@example.com' })
    await queue.add('later', { n: 7 }, { delay: 3_600_000 })
    await queue.upsertJobScheduler('nightly', { pattern: '0 3 * * *', tz: 'UTC' }, { name: 'sweep', data: { all: true } })

    const server = await startWithAdmin(t, ['--source', `main=bullmq+${REDIS}?prefix=${prefix}`, '--allow-actions'])
    const api = as(server, server.operator)
    const counts = async () => (await api.get('/queues')).find((q) => q.name === 'mail')?.counts
    await until('six failures', async () => (await counts())?.failed === 6)

    const page = await api.get('/queues/main/mail/jobs?state=failed&limit=4')
    assert.deepEqual([page.jobs.length, page.total, page.more], [4, 6, true])
    const found = await api.get('/queues/main/mail/jobs?state=failed&search=mailbox%203')
    assert.equal(found.total, 1)
    const broken = await api.get(`/jobs/main/mail/${found.jobs[0].id}`)
    assert.equal(broken.data.apiKey, '[redacted]')
    assert.equal(broken.error, 'Mailbox 3 is full')
    assert.match(broken.failures[0].stack, /bullmq\.test\.mjs/)

    const [group] = await until('one error group', async () => {
      const groups = await api.get('/errors?status=open')
      return groups[0]?.count === 6 && groups
    })
    assert.equal(group.job, 'send')
    await api.patch(`/errors/${group.id}`, { status: 'resolved' })
    assert.equal((await api.get('/errors?status=open')).length, 0)

    const again = await api.act('main', { type: 'retry', queue: 'mail', ids: [broken.id, 'nope'] })
    assert.deepEqual([again.affected, again.errors[0].id], [1, 'nope'])
    await until('the error to reopen', async () => (await api.get('/errors?status=open'))[0]?.id === group.id)

    healthy = true
    await until('job 3 to fail again', async () => (await counts()).failed === 6)
    await api.act('main', { type: 'edit', queue: 'mail', ids: [broken.id], data: { n: 33, apiKey: '[redacted]', to: 'new@example.com' } })
    await api.act('main', { type: 'retry', queue: 'mail', ids: [broken.id] })
    await until('the edited job to run', () => seen.some((job) => job.data.n === 33))
    assert.deepEqual(seen.find((job) => job.data.n === 33).data, { n: 33, apiKey: 'key-3', to: 'new@example.com' })

    assert.equal((await api.act('main', { type: 'retry_all', queue: 'mail' })).affected, 5)
    await until('every retried job to run', () => seen.filter((job) => job.name === 'send').length === 6)

    const [delayed] = (await api.get('/queues/main/mail/jobs?state=delayed&search=later')).jobs
    await api.act('main', { type: 'promote', queue: 'mail', ids: [delayed.id] })
    await until('the promoted job to run', () => seen.some((job) => job.name === 'later'))

    await api.act('main', { type: 'pause', queue: 'mail' })
    assert.equal(await queue.isPaused(), true)
    const plain = await api.act('main', { type: 'enqueue', queue: 'mail', name: 'plain', data: { from: 'board' } })
    const urgent = await api.act('main', { type: 'enqueue', queue: 'mail', name: 'urgent', data: { from: 'board' }, priority: 3 })
    const soon = await api.act('main', { type: 'enqueue', queue: 'mail', name: 'soon', data: {}, delayMs: 700 })
    const dropped = await api.act('main', { type: 'enqueue', queue: 'mail', name: 'dropped', data: {} })
    await api.act('main', { type: 'remove', queue: 'mail', ids: dropped.ids })
    const waiting = await api.get('/queues/main/mail/jobs?state=waiting')
    assert.deepEqual(waiting.jobs.map((job) => job.name).filter((name) => name !== 'soon').sort(), ['plain', 'urgent'])
    await api.act('main', { type: 'resume', queue: 'mail' })
    await until('enqueued jobs to run', () => [plain, urgent, soon].every((made) => seen.some((job) => job.id === made.ids[0])))
    assert.equal(seen.some((job) => job.name === 'dropped'), false)

    const done = await api.get(`/jobs/main/mail/${plain.ids[0]}`)
    assert.deepEqual([done.state, done.result, done.logs], ['completed', { sent: true }, [`sent ${plain.ids[0]}`]])
    assert.equal((await api.get(`/search?id=${plain.ids[0]}`))[0].job.name, 'plain')

    assert.equal((await api.get('/schedules'))[0].pattern, '0 3 * * *')
    await api.act('main', { type: 'remove_schedule', queue: 'mail', ids: ['nightly'] })
    assert.deepEqual(await api.get('/schedules'), [])

    const cleaned = await api.act('main', { type: 'clean', queue: 'mail', state: 'completed' })
    assert.ok(cleaned.affected >= 10, `cleaned ${cleaned.affected}`)
    assert.equal(await queue.getCompletedCount(), 0)

    const totals = await until('history', async () => {
      const { totals } = await api.get('/metrics?source=main&queue=mail&range=1h')
      return totals.completed >= 10 && totals
    })
    assert.equal(totals.failed, 7)
    assert.notEqual(totals.runP95, null)
  })
}

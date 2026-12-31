import assert from 'node:assert/strict'
import test from 'node:test'
import { PgBoss } from 'pg-boss'
import { as, asPerson, POSTGRES, startWithAdmin, until } from './server.mjs'

test('pg-boss: an operator finds, fixes and controls real jobs', async (t) => {
  const schema = `drain_${process.pid}`
  const boss = new PgBoss({ connectionString: POSTGRES, schema })
  boss.on('error', () => {})
  await boss.start()
  t.after(async () => {
    await boss.getDb().executeSql(`DROP SCHEMA ${schema} CASCADE`)
    await boss.stop({ graceful: false })
  })
  await boss.createQueue('reports', { retryLimit: 0 })
  const seen = []
  let healthy = false
  const work = () =>
    boss.work('reports', { pollingIntervalSeconds: 0.5 }, async ([job]) => {
      if (!healthy) throw new Error(`Template ${job.data.n} is missing`)
      seen.push(job)
      return { ok: true }
    })
  for (let n = 1; n <= 3; n++) await boss.send('reports', { n, password: `secret-${n}` })
  const later = await boss.send('reports', { n: 4 }, { startAfter: 3600 })
  const unwanted = await boss.send('reports', { n: 5 }, { startAfter: 3600 })
  await boss.schedule('reports', '0 6 * * *', { daily: true })
  await work()
  await boss.createQueue('archive', { retryLimit: 0, deleteAfterSeconds: 90 * 86_400 })
  const ancient = await boss.send('archive', { n: 0 })
  await boss.fetch('archive')
  await boss.fail('archive', ancient, { message: 'Disk is full' })
  await boss.getDb().executeSql(`UPDATE ${schema}.job SET completed_on = now() - interval '40 days' WHERE id = '${ancient}'`)

  const separator = POSTGRES.includes('?') ? '&' : '?'
  const server = await startWithAdmin(t, ['--source', `boss=pgboss+${POSTGRES}${separator}schema=${schema}`, '--allow-actions'])
  const api = as(server, server.operator)
  const person = asPerson(server)
  const counts = async () => (await api.get('/queues')).find((q) => q.name === 'reports')?.counts
  await until('three failures', async () => (await counts())?.failed === 3)
  assert.equal((await counts()).delayed, 2)

  const found = await api.get('/queues/boss/reports/jobs?state=failed&search=template%202')
  assert.equal(found.total, 1)
  const broken = await api.get(`/jobs/boss/reports/${found.jobs[0].id}`)
  assert.deepEqual([broken.data, broken.error], [{ n: 2, password: '[redacted]' }, 'Template 2 is missing'])
  await until('one error group', async () => (await api.get('/errors'))[0]?.count === 3)
  const old = (await api.get('/errors')).find((group) => group.queue === 'archive')
  assert.deepEqual([old.message, old.count], ['Disk is full', 1])
  const { problems } = await api.get('/problems')
  assert.deepEqual(problems.map(({ kind, queue, fix }) => [kind, queue, fix]), [['repeated_error', 'reports', 'code']])
  const rehearsed = await api.act('boss', { type: 'retry_all', queue: 'reports', dryRun: true })
  assert.deepEqual([rehearsed.dryRun, rehearsed.affected, (await counts()).failed], [true, 3, 3])

  healthy = true
  await api.act('boss', { type: 'edit', queue: 'reports', ids: [broken.id], data: { n: 22, password: '[redacted]' } })
  await api.act('boss', { type: 'retry', queue: 'reports', ids: [broken.id] })
  await until('the edited job to run', () => seen.some((job) => job.data.n === 22 && job.data.password === 'secret-2'))
  assert.equal((await api.act('boss', { type: 'retry_all', queue: 'reports' })).affected, 2)
  await api.act('boss', { type: 'promote', queue: 'reports', ids: [later] })
  await api.act('boss', { type: 'cancel', queue: 'reports', ids: [unwanted] })
  const made = await api.act('boss', { type: 'enqueue', queue: 'reports', name: 'reports', data: { n: 6 } })
  await until('every job to run', () => [1, 3, 4, 6].every((n) => seen.some((job) => job.data.n === n)))
  assert.equal((await api.get(`/jobs/boss/reports/${unwanted}`)).state, 'cancelled')
  await until('the result to be stored', async () => (await api.get(`/jobs/boss/reports/${made.ids[0]}`)).state === 'completed')

  await boss.createQueue('single', { policy: 'stately', retryLimit: 0 })
  const stuck = []
  for (let n = 0; n < 2; n++) {
    stuck.push(await boss.send('single', { n }))
    await boss.fetch('single')
    await boss.fail('single', stuck[n], { message: 'no' })
  }
  const partly = await api.act('boss', { type: 'retry', queue: 'single', ids: stuck })
  assert.deepEqual([partly.affected, partly.errors.map((error) => error.id)], [1, [stuck[1]]])
  assert.equal((await api.get('/queues/boss/reports/jobs?state=completed&search=secret-1')).total, 0)

  await api.act('boss', { type: 'pause', queue: 'reports' })
  assert.equal((await api.get('/queues')).find((q) => q.name === 'reports').paused, true)
  await api.act('boss', { type: 'resume', queue: 'reports' })
  await until('history', async () => (await api.get('/metrics?source=boss&range=1h')).totals.completed >= 5)
  assert.equal((await person.act('boss', { type: 'clean', queue: 'reports', state: 'completed' })).affected, 5)
  assert.equal((await api.get('/schedules'))[0].pattern, '0 6 * * *')
  await person.act('boss', { type: 'remove_schedule', queue: 'reports', ids: [''] })
  assert.deepEqual(await api.get('/schedules'), [])
})

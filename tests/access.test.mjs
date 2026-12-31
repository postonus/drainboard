import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import { as, start, startWithAdmin, until } from './server.mjs'

const fakeSource = async (t) => {
  const actions = []
  const counts = { waiting: 1, active: 0, delayed: 0, retrying: 0, blocked: 0, completed: 0, failed: 0, cancelled: 0 }
  const job = {
    queue: 'a queue/with & signs', id: 'job/1', name: 'sync', state: 'waiting', priority: 0, attempts: 0, maxAttempts: 1, createdAt: 1, runAt: null, startedAt: null,
    finishedAt: null, error: '', data: { nested: [{ authToken: 'abc', keep: 1 }] }, result: null, options: null, progress: null, failures: [], logs: [], worker: '', parent: null, children: [],
  }
  const routes = {
    '/info': { kind: 'custom', version: '1', states: ['waiting'], actions: ['remove'], schedules: false, note: '' },
    '/queues': [{ name: job.queue, paused: false, counts, oldestWaiting: 1 }],
    '/events': { events: Array.from({ length: 3 }, () => ({ queue: job.queue, kind: 'failed', at: 9e18, count: 9e18, runMs: 9e18, message: 'huge' })), cursor: '1' },
  }
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      if (req.headers.authorization !== 'Bearer s3/cr+et=') return res.writeHead(401).end()
      const answer = req.method === 'POST' ? (actions.push(JSON.parse(body)), { affected: 1, ids: [], errors: [] })
        : (routes[url.pathname] ?? (url.pathname.endsWith('/jobs') ? { jobs: [job], total: 1, scanned: 0, more: false } : job))
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answer))
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  return { url: `http://:s3/cr+et=@127.0.0.1:${server.address().port}`, actions, job }
}

test('roles, sign-in and read-only mode hold for a source that speaks the HTTP protocol', async (t) => {
  const fake = await fakeSource(t)
  const server = await startWithAdmin(t, ['--source', `app=${fake.url}`])
  const { call } = server
  await until('the source', async () => (await call('GET', '/queues', { token: server.viewer })).body.length === 1)
  const queue = encodeURIComponent(fake.job.queue)
  const page = await as(server, server.viewer).get(`/queues/app/${queue}/jobs?state=waiting`)
  assert.deepEqual(page.jobs[0].data, { nested: [{ authToken: '[redacted]', keep: 1 }] })
  assert.equal((await as(server, server.viewer).get(`/jobs/app/${queue}/${encodeURIComponent(fake.job.id)}`)).id, fake.job.id)

  const remove = { type: 'remove', queue: fake.job.queue, ids: ['job/1'] }
  const code = async (method, path, options) => {
    const answer = await call(method, path, options)
    return [answer.status, answer.body?.code]
  }
  assert.deepEqual(await code('GET', '/queues'), [401, 'unauthenticated'])
  assert.deepEqual(await code('GET', '/queues', { token: 'wrong' }), [401, 'unauthenticated'])
  assert.deepEqual(await code('POST', '/actions/app', { token: server.viewer, body: remove }), [403, 'forbidden'])
  assert.deepEqual(await code('POST', '/actions/app', { token: server.operator, body: remove }), [403, 'read_only'])
  assert.deepEqual(await code('GET', '/users', { token: server.operator }), [403, 'forbidden'])
  assert.deepEqual(await code('POST', '/setup', { body: { code: server.code(), name: 'Eve', password: 'long enough password' } }), [403, 'forbidden'])
  assert.deepEqual(await code('POST', '/users', { cookie: server.cookie, headers: { origin: 'https://evil.example' }, body: { name: 'x', password: 'long enough password', role: 'admin' } }), [403, 'forbidden'])
  assert.deepEqual(fake.actions, [])

  const [ada] = await as(server, server.admin).get('/users')
  assert.deepEqual(await code('DELETE', `/users/${ada.id}`, { cookie: server.cookie }), [409, 'conflict'])
  assert.deepEqual(await code('PATCH', `/users/${ada.id}`, { cookie: server.cookie, body: { role: 'viewer' } }), [409, 'conflict'])
  const bob = await as(server, server.admin).post('/users', { name: 'Bob', password: 'bobs long password', role: 'viewer' })
  const signedIn = await call('POST', '/login', { body: { name: 'bob', password: 'bobs long password' } })
  assert.equal(signedIn.body.user.role, 'viewer')
  assert.equal((await call('DELETE', `/users/${bob.id}`, { cookie: server.cookie })).status, 204)
  assert.deepEqual(await code('GET', '/queues', { cookie: signedIn.cookie }), [401, 'unauthenticated'])
  assert.deepEqual(await code('POST', '/login', { body: { name: 'nobody', password: 'wrong password' } }), [401, 'unauthenticated'])
  assert.deepEqual(await code('POST', '/login', { body: { name: 'x'.repeat(500_000), password: 'wrong password' } }), [401, 'unauthenticated'])
  for (let n = 0; n < 10; n++) await call('POST', '/login', { body: { name: 'Ada', password: 'wrong password' } })
  assert.deepEqual(await code('POST', '/login', { body: { name: 'Ada', password: 'wrong password' } }), [429, 'rate_limited'])

  assert.equal((await call('POST', '/logout', { cookie: server.cookie })).status, 204)
  assert.deepEqual(await code('GET', '/queues', { cookie: server.cookie }), [401, 'unauthenticated'])
  const audit = await as(server, server.admin).get('/audit')
  assert.deepEqual(audit.slice(0, 2).map((entry) => entry.action), ['remove_user', 'add_user'])
})

test('the demo runs without sign-in and its jobs react to actions', async (t) => {
  const server = await start(t, ['--demo'])
  const api = as(server)
  await until('demo queues', async () => (await api.get('/queues')).length === 5)
  const failed = await api.get('/queues/demo/webhooks/jobs?state=failed&limit=1')
  assert.deepEqual((await api.get('/queues/demo/webhooks/jobs?state=failed&offset=9223372036854775807')).jobs, [])
  assert.equal((await api.act('demo', { type: 'retry', queue: 'webhooks', ids: [failed.jobs[0].id] })).affected, 1)
  await assert.rejects(api.act('demo', { type: 'clean', queue: 'webhooks' }), /state is required/)
  assert.ok((await api.get('/errors')).length > 3)
  assert.ok((await api.get('/metrics?range=24h')).totals.completed > 10_000)
  const html = await (await fetch(server.origin)).text()
  assert.match(html, /<div id="root">/)
  assert.equal((await fetch(`${server.origin}/openapi.yaml`)).status, 200)
})

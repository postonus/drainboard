import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import test from 'node:test'
import { promisify } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { start, startWithAdmin, until } from './server.mjs'

const run = promisify(execFile)
const binary = new URL('../drainboard', import.meta.url).pathname

const connect = async (t, origin, headers = {}) => {
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), { requestInit: { headers } }))
  t.after(() => client.close())
  return async (name, args = {}) => {
    const answer = await client.callTool({ name, arguments: args })
    return answer.isError ? { failed: answer.content[0].text } : JSON.parse(answer.content[0].text)
  }
}

test('an agent goes from an error to a retried job over MCP', async (t) => {
  const server = await start(t, ['--demo'])
  const call = await connect(t, server.origin)
  const [broken] = await until('errors', async () => {
    const groups = (await call('list_errors')).filter((group) => group.queue === 'webhooks')
    return groups.length && groups
  })
  const detail = await call('get_error', { id: broken.id })
  assert.match(detail.stack, /deliver/)
  const failed = await call('list_jobs', { source: 'demo', queue: 'webhooks', state: 'failed', limit: 3 })
  const job = await call('get_job', { source: 'demo', queue: 'webhooks', id: failed.jobs[0].id })
  assert.equal(job.state, 'failed')
  assert.equal((await call('run_action', { source: 'demo', queue: 'webhooks', type: 'retry', ids: [job.id] })).affected, 1)
  assert.equal((await call('set_error_status', { id: broken.id, status: 'ignored' })).group.status, 'ignored')
  assert.match((await call('get_job', { source: 'demo', queue: 'webhooks', id: 'missing' })).failed, /not in webhooks/)

  const { stdout } = await run(binary, ['get', '/queues', '--url', server.origin])
  assert.equal(JSON.parse(stdout).length, 5)
  const paused = await run(binary, ['post', '/actions/demo', '{"type":"pause","queue":"emails"}', '--url', server.origin])
  assert.equal(JSON.parse(paused.stdout).affected, 1)
  await assert.rejects(run(binary, ['get', '/jobs/demo/emails/missing', '--url', server.origin]), (error) => error.code === 1 && /not_found/.test(error.stdout))
})

test('MCP keeps to the token role and never offers changes on a read-only server', async (t) => {
  const server = await startWithAdmin(t, ['--source', 'gone=bullmq+redis://127.0.0.1:1'])
  await assert.rejects(connect(t, server.origin))
  await assert.rejects(connect(t, server.origin, { cookie: server.cookie }))
  const call = await connect(t, server.origin, { authorization: `Bearer ${server.viewer}` })
  assert.equal((await until('the source to be tried', async () => {
    const [source] = await call('list_sources')
    return source.error !== 'Connecting' && source
  })).healthy, false)
  assert.match((await call('set_error_status', { id: 1, status: 'resolved' })).failed, /operator role/)
  await assert.rejects(async () => assert.ok(!(await call('run_action', { source: 'gone', queue: 'x', type: 'pause' })).failed))
})

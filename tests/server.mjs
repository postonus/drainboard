import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import Ajv from 'ajv/dist/2020.js'
import { parse } from 'yaml'

export const REDIS = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6399'
export const POSTGRES = process.env.TEST_POSTGRES_URL ?? 'postgres://drain@127.0.0.1:5499/jobs'

const contract = parse(readFileSync(new URL('../api/openapi.yaml', import.meta.url), 'utf8'))
const ajv = new Ajv({ strict: false, validateFormats: false })
ajv.addSchema(contract, 'api')

const operations = Object.entries(contract.paths).flatMap(([path, methods]) =>
  Object.entries(methods)
    .filter(([method]) => method !== 'parameters')
    .map(([method, operation]) => ({
      method: method.toUpperCase(),
      pattern: new RegExp(`^${path.replace(/\{\w+\}/g, '[^/]+')}$`),
      pointer: `api#/paths/${path.replaceAll('~', '~0').replaceAll('/', '~1')}/${method}/responses`,
      operation,
    })),
)

const assertContract = (method, path, status, body) => {
  const found = operations.find((one) => one.method === method && one.pattern.test(path.split('?')[0]))
  assert.ok(found, `${method} ${path} is not in the contract`)
  if (status === 204) return
  if (status < 300) assert.ok(found.operation.responses[status], `${method} ${path} answered ${status}, which the contract does not list`)
  const response = found.operation.responses[status] ?? contract.components.responses.Problem
  const pointer = response.$ref ? `api${response.$ref}` : status < 300 ? `${found.pointer}/${status}` : 'api#/components/responses/Problem'
  const check = ajv.compile({ $ref: `${pointer}/content/application~1json/schema` })
  assert.ok(check(body), `${method} ${path}: ${ajv.errorsText(check.errors)}\n${JSON.stringify(body).slice(0, 600)}`)
}

export const until = async (what, probe, ms = 20_000) => {
  const end = Date.now() + ms
  for (;;) {
    const value = await probe()
    if (value) return value
    assert.ok(Date.now() < end, `Timed out waiting for ${what}`)
    await sleep(150)
  }
}

export const start = async (t, args, env = {}) => {
  const folder = mkdtempSync(join(tmpdir(), 'drainboard-'))
  const child = spawn(new URL('../drainboard', import.meta.url).pathname, ['--port', '0', '--db', join(folder, 'history.db'), ...args], { env: { ...process.env, ...env } })
  let log = ''
  child.stderr.on('data', (chunk) => (log += chunk))
  const ended = new Promise((resolve) => child.on('exit', (code) => resolve(code)))
  t.after(async () => {
    child.kill('SIGTERM')
    const code = await Promise.race([ended, sleep(8000, 'still running', { ref: false })])
    if (code === 'still running') child.kill('SIGKILL')
    rmSync(folder, { recursive: true, force: true })
    assert.equal(code, 0, `Drainboard did not stop cleanly: ${code}\n${log}`)
  })
  const origin = await until('the server to start', () => log.match(/http:\/\/\S+/)?.[0])
  const call = async (method, path, { body, token, cookie, headers } = {}) => {
    const response = await fetch(`${origin}/api/v1${path}`, {
      method,
      headers: {
        ...(token && { authorization: `Bearer ${token}` }),
        ...(cookie && { cookie }),
        ...headers,
      },
      body: body && JSON.stringify(body),
    })
    const text = await response.text()
    const parsed = text ? JSON.parse(text) : null
    assertContract(method, path, response.status, parsed)
    return { status: response.status, body: parsed, cookie: response.headers.get('set-cookie')?.split(';')[0] }
  }
  const code = () => log.match(/this code: (\w+)/)?.[1]
  return { origin, call, code, log: () => log }
}

export const startWithAdmin = async (t, args, env) => {
  const server = await start(t, args, env)
  const setup = await server.call('POST', '/setup', { body: { code: server.code(), name: 'Ada', password: 'correct horse battery' } })
  assert.equal(setup.status, 200)
  const token = async (role) =>
    (await server.call('POST', '/tokens', { cookie: setup.cookie, body: { name: `${role} token`, role } })).body.secret
  return { ...server, cookie: setup.cookie, admin: await token('admin'), operator: await token('operator'), viewer: await token('viewer') }
}

export const as = (server, token) => {
  const ok = async (method, path, body) => {
    const answer = await server.call(method, path, { token, body })
    assert.ok(answer.status < 300, `${method} ${path} answered ${answer.status}: ${JSON.stringify(answer.body)}`)
    return answer.body
  }
  return {
    get: (path) => ok('GET', path),
    act: (source, action) => ok('POST', `/actions/${source}`, action),
    patch: (path, body) => ok('PATCH', path, body),
    post: (path, body) => ok('POST', path, body),
  }
}

export const asPerson = (server) =>
  as({ call: (method, path, asked) => server.call(method, path, { ...asked, cookie: server.cookie }) })

export const connect = async (t, origin, headers = {}) => {
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), { requestInit: { headers } }))
  t.after(() => client.close())
  return async (name, args = {}) => {
    const answer = await client.callTool({ name, arguments: args })
    return answer.isError ? { failed: answer.content[0].text } : JSON.parse(answer.content[0].text)
  }
}

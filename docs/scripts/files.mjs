import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import server from '../dist/server/server.js'

const pages = readdirSync('dist/client/docs', { recursive: true })
  .filter((file) => file.endsWith('.html'))
  .map((file) => `/docs/${file.slice(0, -5)}`)
const paths = ['/docs', ...pages].flatMap((page) => [`${page}.md`, `/og${page}/image.webp`])

for (const path of ['/llms.txt', '/llms-full.txt', '/api/search', '/404.html', ...paths]) {
  const reply = await server.fetch(new Request(`http://localhost${path}`))
  if (!reply.ok && path !== '/404.html') throw new Error(`${path} answered ${reply.status}`)
  mkdirSync(dirname(`dist/client${path}`), { recursive: true })
  writeFileSync(`dist/client${path}`, Buffer.from(await reply.arrayBuffer()))
}
process.exit()

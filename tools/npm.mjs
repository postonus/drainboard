import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const version = readFileSync('package.blood', 'utf8').match(/version: "(.+?)"/)[1]
const platforms = { 'darwin-arm64': 'darwin-arm64', 'linux-x64': 'linux-amd64', 'linux-arm64': 'linux-arm64' }
const shared = {
  version,
  license: 'Apache-2.0',
  homepage: 'https://drainboard.pages.dev',
  repository: { type: 'git', url: 'git+https://github.com/postonus/drainboard.git' },
}

const pack = (name, manifest, files) => {
  const folder = `dist/npm/${name}`
  mkdirSync(folder, { recursive: true })
  writeFileSync(`${folder}/package.json`, `${JSON.stringify({ name, ...shared, ...manifest }, null, 2)}\n`)
  for (const [from, to] of files) copyFileSync(from, `${folder}/${to}`)
  for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) copyFileSync(file, `${folder}/${file}`)
  return folder
}

const built = Object.entries(platforms).filter(([, folder]) => existsSync(`dist/${folder}/drainboard`))
if (!process.argv.includes('--partial') && built.length !== Object.keys(platforms).length) throw new Error('A platform build is missing from dist/')

for (const [platform, folder] of built) {
  const [os, cpu] = platform.split('-')
  const target = pack(
    `drainboard-${platform}`,
    { description: `Drainboard for ${platform}`, os: [os], cpu: [cpu], ...(os === 'linux' && { libc: ['glibc'] }) },
    [[`dist/${folder}/drainboard`, 'drainboard']],
  )
  chmodSync(`${target}/drainboard`, 0o755)
}

pack(
  'drainboard',
  {
    description: 'Every job queue on one board: BullMQ, pg-boss and any other queue. Self-hosted, with an MCP server.',
    keywords: ['bullmq', 'pg-boss', 'queue', 'jobs', 'dashboard', 'mcp', 'self-hosted'],
    type: 'module',
    bin: { drainboard: 'drainboard.mjs' },
    engines: { node: '>=20' },
    optionalDependencies: Object.fromEntries(built.map(([platform]) => [`drainboard-${platform}`, version])),
  },
  [['npm/drainboard.mjs', 'drainboard.mjs'], ['README.md', 'README.md']],
)

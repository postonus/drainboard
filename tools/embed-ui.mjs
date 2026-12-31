import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

const root = new URL('../web/dist/', import.meta.url).pathname
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
}
const files = existsSync(root)
  ? readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && types[extname(entry.name)])
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
  : []
const rows = files.map((file) => {
  const packed = gzipSync(readFileSync(file), { level: 9 }).toString('base64')
  return `        File { path: "/${relative(root, file)}", kind: "${types[extname(file)]}", packed: "${packed}" },`
})
const contract = gzipSync(readFileSync(new URL('../api/openapi.yaml', import.meta.url)), { level: 9 }).toString('base64')
rows.push(`        File { path: "/openapi.yaml", kind: "application/yaml", packed: "${contract}" },`)
writeFileSync(
  new URL('../src/gen/ui.blood', import.meta.url),
  `namespace drainboard.ui\n\npub fn files() -> Vec<File> {\n    [\n${rows.join('\n')}\n    ]\n}\n`,
)

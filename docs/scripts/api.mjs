import { rmSync } from 'node:fs'
import { generateFiles } from 'fumadocs-openapi'
import { createOpenAPI } from 'fumadocs-openapi/server'

rmSync('content/docs/api', { recursive: true, force: true })
await generateFiles({
  input: createOpenAPI({ input: ['../api/openapi.yaml'] }),
  output: './content/docs/api',
  per: 'tag',
  includeDescription: true,
})

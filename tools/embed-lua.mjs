import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../vendor/bullmq/', import.meta.url)
const constants = readdirSync(root)
  .filter((version) => /^v\d+$/.test(version))
  .flatMap((version) =>
    readdirSync(new URL(`${version}/`, root))
      .filter((file) => file.endsWith('.lua'))
      .map((file) => {
        const text = readFileSync(new URL(`${version}/${file}`, root), 'utf8')
        const name = file.replace(/-\d+\.lua$/, '').replace(/[A-Z]/g, (letter) => `_${letter}`)
        return `pub const ${name.toUpperCase()}_${version.toUpperCase()}: str = r##"${text}"##\n`
      }),
  )
writeFileSync(new URL('../src/gen/lua.blood', import.meta.url), `namespace drainboard.lua\n\n${constants.join('\n')}`)

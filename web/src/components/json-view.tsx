import type { ReactNode } from 'react'

import { CopyButton } from '@/components/copy-button'
import { toJson } from '@/lib/format'

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g
const HIGHLIGHT_LIMIT = 60_000

function highlight(json: string) {
  if (json.length > HIGHLIGHT_LIMIT) return json
  const parts: ReactNode[] = []
  let last = 0
  for (const match of json.matchAll(TOKEN)) {
    const [text, quoted, colon] = match
    parts.push(json.slice(last, match.index))
    last = match.index + text.length
    if (quoted && colon)
      parts.push(
        <span key={match.index} className="text-foreground">
          {quoted}
        </span>,
        colon,
      )
    else
      parts.push(
        <span key={match.index} className="text-code">
          {text}
        </span>,
      )
  }
  parts.push(json.slice(last))
  return parts
}

export function JsonView({ title, value }: { title: string; value: unknown }) {
  const json = toJson(value)
  return (
    <section className="bg-card overflow-hidden rounded-lg border">
      <header className="flex h-9 items-center justify-between border-b pr-1 pl-3">
        <h3 className="font-medium">{title}</h3>
        <CopyButton text={json} what={title.toLowerCase()} />
      </header>
      <pre
        tabIndex={0}
        aria-label={title}
        className="text-muted-foreground max-h-96 overflow-auto p-3 font-mono text-xs leading-relaxed"
      >
        {highlight(json)}
      </pre>
    </section>
  )
}

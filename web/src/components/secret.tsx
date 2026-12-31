import { CopyButton } from './copy-button'

export function Secret({ value, what }: { value: string; what: string }) {
  return (
    <div className="bg-muted flex items-start gap-1 rounded-lg border p-1 pl-3">
      <code className="min-w-0 flex-1 overflow-x-auto py-1 font-mono text-xs leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap">
        {value}
      </code>
      <CopyButton text={value} what={what} />
    </div>
  )
}

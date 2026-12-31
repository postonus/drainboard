import { CopyButton } from '@/components/copy-button'

export function StackView({ stack, title = 'Stack' }: { stack: string; title?: string }) {
  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="flex h-9 items-center justify-between border-b pr-1 pl-3">
        <h3 className="font-medium">{title}</h3>
        <CopyButton text={stack} what="stack" />
      </div>
      <pre
        tabIndex={0}
        aria-label={title}
        className="max-h-80 overflow-auto p-3 font-mono text-xs leading-relaxed"
      >
        {stack}
      </pre>
    </div>
  )
}

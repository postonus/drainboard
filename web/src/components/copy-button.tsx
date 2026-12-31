import { Copy01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'

export async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`Copied ${what}`)
  } catch {
    toast.error('Your browser blocked copying. Select the text and copy it by hand.')
  }
}

export function CopyButton({ text, what }: { text: string; what: string }) {
  return (
    <Button variant="ghost" size="icon-sm" aria-label={`Copy ${what}`} onClick={() => copyText(text, what)}>
      <HugeiconsIcon icon={Copy01Icon} />
    </Button>
  )
}

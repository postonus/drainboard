import { useForm } from '@tanstack/react-form'
import * as z from 'zod'

import { JsonEditor, jsonText } from '@/components/json-editor'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Job } from '@/lib/api'
import { parseExact } from '@/lib/exact-json'
import { toJson } from '@/lib/format'
import { useSavePayload } from '@/lib/mutations'

export function EditJob({
  source,
  job,
  retry,
  onClose,
}: {
  source: string
  job: Job
  retry: boolean
  onClose: () => void
}) {
  const save = useSavePayload(source, job.queue, job.id)
  const form = useForm({
    defaultValues: { data: toJson(job.data) },
    validators: { onSubmit: z.object({ data: jsonText }) },
    onSubmit: async ({ value }) => {
      const { result } = await save.mutateAsync({ data: parseExact(value.data), retry })
      if (result.errors.length === 0) onClose()
    },
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{retry ? 'Edit and retry' : 'Edit payload'}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            form.handleSubmit().catch(() => undefined)
          }}
        >
          <form.Field name="data">
            {(field) => (
              <JsonEditor
                id="payload"
                label="Payload"
                value={field.state.value}
                issues={field.state.meta.errors}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {retry ? 'Save and retry' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

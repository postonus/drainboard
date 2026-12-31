import { useForm } from '@tanstack/react-form'
import * as z from 'zod'

import { JsonEditor, jsonText } from '@/components/json-editor'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useRunAction } from '@/lib/mutations'

const wholeNumber = (message: string) => z.string().regex(/^\d*$/, message)

const schema = z.object({
  name: z.string().trim().min(1, 'Enter the job name your worker expects'),
  data: jsonText,
  delay: wholeNumber('Enter whole seconds'),
  attempts: wholeNumber('Enter a whole number'),
  priority: wholeNumber('Enter a whole number'),
})

const optional = (text: string) => (text === '' ? undefined : Number(text))

export function AddJob({ source, queue, onClose }: { source: string; queue: string; onClose: () => void }) {
  const run = useRunAction(source)
  const form = useForm({
    defaultValues: { name: '', data: '{}', delay: '', attempts: '', priority: '' },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const data: unknown = JSON.parse(value.data)
      const delay = optional(value.delay)
      const result = await run.mutateAsync({
        type: 'enqueue',
        queue,
        name: value.name.trim(),
        data,
        delayMs: delay === undefined ? undefined : delay * 1_000,
        attempts: optional(value.attempts),
        priority: optional(value.priority),
      })
      if (result.errors.length === 0) onClose()
    },
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add a job to {queue}</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            form.handleSubmit().catch(() => undefined)
          }}
        >
          <form.Field name="name">
            {(field) => (
              <TextField
                id="job-name"
                label="Job name"
                value={field.state.value}
                issues={field.state.meta.errors}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
          <form.Field name="data">
            {(field) => (
              <JsonEditor
                id="job-payload"
                label="Payload"
                value={field.state.value}
                issues={field.state.meta.errors}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <form.Field name="delay">
              {(field) => (
                <TextField
                  id="job-delay"
                  label="Delay in seconds"
                  inputMode="numeric"
                  placeholder="0"
                  value={field.state.value}
                  issues={field.state.meta.errors}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
            <form.Field name="attempts">
              {(field) => (
                <TextField
                  id="job-attempts"
                  label="Attempts"
                  inputMode="numeric"
                  placeholder="1"
                  value={field.state.value}
                  issues={field.state.meta.errors}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
            <form.Field name="priority">
              {(field) => (
                <TextField
                  id="job-priority"
                  label="Priority"
                  inputMode="numeric"
                  placeholder="0"
                  value={field.state.value}
                  issues={field.state.meta.errors}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={run.isPending}>
              Add job
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

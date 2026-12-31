import { useForm } from '@tanstack/react-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import * as z from 'zod'

import { ROLE_HINT, RoleSelect } from '@/components/role-select'
import { Secret } from '@/components/secret'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { api, tokensQuery, unwrap } from '@/lib/api'

const schema = z.object({
  name: z.string().trim().min(1, 'Say what will use this token').max(64, 'Use 64 characters or fewer'),
  role: z.enum(['viewer', 'operator', 'admin']),
})

export function CreateToken({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const create = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => unwrap(api.POST('/tokens', { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: tokensQuery.queryKey }),
  })
  const defaultValues: z.infer<typeof schema> = { name: '', role: 'viewer' }
  const form = useForm({
    defaultValues,
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => create.mutateAsync({ ...value, name: value.name.trim() }).catch(() => undefined),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{create.data ? 'Copy your token' : 'Create token'}</DialogTitle>
        </DialogHeader>
        {create.data ? (
          <div className="flex flex-col gap-4">
            <p>Copy it now. Drainboard does not show this token again.</p>
            <Secret value={create.data.secret} what="token" />
            <DialogFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              void form.handleSubmit()
            }}
          >
            <form.Field name="name">
              {(field) => (
                <TextField
                  id="token-name"
                  label="Name"
                  placeholder="Deploy script"
                  autoComplete="off"
                  value={field.state.value}
                  issues={field.state.meta.errors}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
            <form.Field name="role">
              {(field) => (
                <Field>
                  <FieldLabel htmlFor="token-role">Role</FieldLabel>
                  <RoleSelect
                    id="token-role"
                    label="Role"
                    value={field.state.value}
                    onChange={field.handleChange}
                  />
                  <FieldDescription>{ROLE_HINT[field.state.value]}</FieldDescription>
                </Field>
              )}
            </form.Field>
            {create.error && (
              <p role="alert" className="text-destructive">
                {create.error.message}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={create.isPending}>
                Create token
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

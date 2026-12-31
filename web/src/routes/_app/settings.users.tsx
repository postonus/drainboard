import { useForm } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import * as z from 'zod'

import { Confirm, type ConfirmRequest } from '@/components/confirm'
import { Ago, Loaded, Panel, Topic } from '@/components/page'
import { ROLE_HINT, RoleSelect } from '@/components/role-select'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { useMe } from '@/lib/access'
import { adminOnly } from '@/lib/admin-only'
import { api, done, unwrap, usersQuery, type Role, type User } from '@/lib/api'

export const Route = createFileRoute('/_app/settings/users')({ beforeLoad: adminOnly, component: Users })

function Users() {
  const query = useQuery(usersQuery)
  const [adding, setAdding] = useState(false)
  return (
    <Topic title="Users" action={<Button onClick={() => setAdding(true)}>Add user</Button>}>
      <Panel>
        <Loaded query={query} rows={3}>
          {(users) => (
            <ul className="divide-y">
              {users.map((user) => (
                <UserRow key={user.id} user={user} />
              ))}
            </ul>
          )}
        </Loaded>
      </Panel>
      {adding && <AddUser onClose={() => setAdding(false)} />}
    </Topic>
  )
}

const onError = (error: Error) => toast.error(error.message)

function UserRow({ user }: { user: User }) {
  const client = useQueryClient()
  const self = useMe().user?.name === user.name
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null)
  const path = { params: { path: { id: user.id } } }
  const onSettled = () => client.invalidateQueries({ queryKey: usersQuery.queryKey })
  const change = useMutation({
    mutationFn: (role: Role) => unwrap(api.PATCH('/users/{id}', { ...path, body: { role } })),
    onSuccess: () => toast.success(`Changed the role of ${user.name}`),
    onError,
    onSettled,
  })
  const remove = useMutation({
    mutationFn: () => done(api.DELETE('/users/{id}', path)),
    onSuccess: () => toast.success(`Removed ${user.name}`),
    onError,
    onSettled,
  })
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
      <span className="min-w-0 flex-1 basis-28">
        <span className="font-medium [overflow-wrap:anywhere]">{user.name}</span>
        {self && <span className="text-muted-foreground"> (you)</span>}
        <span className="text-muted-foreground block text-xs">
          Added <Ago at={user.createdAt} />
        </span>
      </span>
      <RoleSelect
        label={`Role of ${user.name}`}
        value={user.role}
        disabled={self || change.isPending}
        onChange={(role) => change.mutate(role)}
      />
      {!self && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Remove ${user.name}`}
          onClick={() =>
            setConfirming({
              title: `Remove ${user.name}?`,
              body: 'They are signed out everywhere and can no longer sign in.',
              confirm: 'Remove user',
              run: () => remove.mutate(),
            })
          }
        >
          Remove
        </Button>
      )}
      <Confirm request={confirming} onClose={() => setConfirming(null)} />
    </li>
  )
}

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(64, 'Use 64 characters or fewer'),
  password: z.string().min(10, 'Use at least 10 characters').max(256, 'Use 256 characters or fewer'),
  role: z.enum(['viewer', 'operator', 'admin']),
})

function AddUser({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const create = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => unwrap(api.POST('/users', { body })),
    onSuccess: async (user) => {
      toast.success(`Added ${user.name}`)
      onClose()
      await client.invalidateQueries({ queryKey: usersQuery.queryKey })
    },
  })
  const defaultValues: z.infer<typeof schema> = { name: '', password: '', role: 'viewer' }
  const form = useForm({
    defaultValues,
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => create.mutateAsync({ ...value, name: value.name.trim() }).catch(() => undefined),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add user</DialogTitle>
        </DialogHeader>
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
                id="user-name"
                label="Name"
                autoComplete="off"
                value={field.state.value}
                issues={field.state.meta.errors}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
          <form.Field name="password">
            {(field) => (
              <TextField
                id="user-password"
                label="Password"
                type="password"
                autoComplete="new-password"
                hint="At least 10 characters. Send it to them yourself."
                value={field.state.value}
                issues={field.state.meta.errors}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
          <form.Field name="role">
            {(field) => (
              <Field>
                <FieldLabel htmlFor="user-role">Role</FieldLabel>
                <RoleSelect
                  id="user-role"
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
              Add user
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

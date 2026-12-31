import { useForm } from '@tanstack/react-form'
import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import * as z from 'zod'

import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { api, meQuery, unwrap } from '@/lib/api'

const inApp = (path: string | undefined) => (path?.startsWith('/') && !path.startsWith('//') ? path : '/')

export const Route = createFileRoute('/login')({
  validateSearch: z.object({
    next: z.string().optional().catch(undefined),
    code: z.coerce.string().optional().catch(undefined),
  }),
  beforeLoad: async ({ context, search }) => {
    const me = await context.queryClient.ensureQueryData(meQuery)
    if (me.user) throw redirect({ href: inApp(search.next) })
  },
  component: LoginPage,
})

const loginSchema = z.object({
  code: z.string(),
  name: z.string().trim().min(1, 'Enter your name'),
  password: z.string().min(1, 'Enter your password'),
})

const setupSchema = z.object({
  code: z.string().trim().min(1, 'Enter the setup code'),
  name: z.string().trim().min(1, 'Choose a name').max(64, 'Use 64 characters or fewer'),
  password: z.string().min(10, 'Use at least 10 characters').max(256, 'Use 256 characters or fewer'),
})

function LoginPage() {
  const { queryClient } = Route.useRouteContext()
  const { next, code } = Route.useSearch()
  const router = useRouter()
  const { setupRequired } = useSuspenseQuery(meQuery).data

  const signIn = useMutation({
    mutationFn: ({ code: setupCode, name, password }: z.infer<typeof setupSchema>) =>
      setupRequired
        ? unwrap(api.POST('/setup', { body: { code: setupCode.trim(), name: name.trim(), password } }))
        : unwrap(api.POST('/login', { body: { name: name.trim(), password } })),
    onSuccess: async (me) => {
      queryClient.setQueryData(meQuery.queryKey, me)
      await router.navigate({ href: inApp(next) })
    },
  })

  const form = useForm({
    defaultValues: { code: code ?? '', name: '', password: '' },
    validators: { onSubmit: setupRequired ? setupSchema : loginSchema },
    onSubmit: ({ value }) => signIn.mutateAsync(value).catch(() => undefined),
  })

  return (
    <main className="bg-sidebar grid min-h-svh place-items-center p-4">
      <div className="bg-card w-full max-w-sm rounded-2xl border p-6 shadow-sm">
        <h1 className="mb-5 text-xl font-semibold tracking-tight">
          {setupRequired ? 'Set up Drainboard' : 'Sign in to Drainboard'}
        </h1>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <FieldGroup>
            {setupRequired && (
              <form.Field name="code">
                {(field) => (
                  <TextField
                    id="code"
                    label="Setup code"
                    hint="Printed in the server log when it started."
                    autoComplete="one-time-code"
                    value={field.state.value}
                    issues={field.state.meta.errors}
                    onChange={field.handleChange}
                  />
                )}
              </form.Field>
            )}
            <form.Field name="name">
              {(field) => (
                <TextField
                  id="name"
                  label="Name"
                  autoComplete="username"
                  autoCapitalize="none"
                  value={field.state.value}
                  issues={field.state.meta.errors}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
            <form.Field name="password">
              {(field) => (
                <TextField
                  id="password"
                  label="Password"
                  type="password"
                  hint={setupRequired ? 'At least 10 characters.' : undefined}
                  autoComplete={setupRequired ? 'new-password' : 'current-password'}
                  value={field.state.value}
                  issues={field.state.meta.errors}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
            {signIn.error && (
              <p role="alert" className="text-destructive">
                {signIn.error.message}
              </p>
            )}
            <Button type="submit" size="lg" disabled={signIn.isPending}>
              {setupRequired ? 'Create admin account' : 'Sign in'}
            </Button>
          </FieldGroup>
        </form>
      </div>
    </main>
  )
}

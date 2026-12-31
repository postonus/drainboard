import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'

import { Confirm, type ConfirmRequest } from '@/components/confirm'
import { Ago, Empty, Loaded, Panel, Topic } from '@/components/page'
import { roleLabel } from '@/components/role-select'
import { Button } from '@/components/ui/button'
import { CreateToken } from '@/features/create-token'
import { adminOnly } from '@/lib/admin-only'
import { api, done, tokensQuery, type Token } from '@/lib/api'

export const Route = createFileRoute('/_app/settings/tokens')({ beforeLoad: adminOnly, component: Tokens })

function Tokens() {
  const query = useQuery(tokensQuery)
  const [creating, setCreating] = useState(false)
  return (
    <Topic title="API tokens" action={<Button onClick={() => setCreating(true)}>Create token</Button>}>
      <Panel>
        <Loaded query={query} rows={3}>
          {(tokens) =>
            tokens.length === 0 ? (
              <Empty title="No tokens yet">Scripts and coding agents sign in with a token.</Empty>
            ) : (
              <ul className="divide-y">
                {tokens.map((token) => (
                  <TokenRow key={token.id} token={token} />
                ))}
              </ul>
            )
          }
        </Loaded>
      </Panel>
      {creating && <CreateToken onClose={() => setCreating(false)} />}
    </Topic>
  )
}

function TokenRow({ token }: { token: Token }) {
  const client = useQueryClient()
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null)
  const revoke = useMutation({
    mutationFn: () => done(api.DELETE('/tokens/{id}', { params: { path: { id: token.id } } })),
    onSuccess: () => toast.success(`Revoked ${token.name}`),
    onError: (error) => toast.error(error.message),
    onSettled: () => client.invalidateQueries({ queryKey: tokensQuery.queryKey }),
  })
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2.5">
      <span className="min-w-0 flex-1 basis-40 font-medium [overflow-wrap:anywhere]">{token.name}</span>
      <span>{roleLabel(token.role)}</span>
      <span className="text-muted-foreground">
        {token.usedAt === null ? (
          'Never used'
        ) : (
          <>
            Used <Ago at={token.usedAt} />
          </>
        )}
      </span>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Revoke ${token.name}`}
        onClick={() =>
          setConfirming({
            title: `Revoke ${token.name}?`,
            body: 'Anything that uses this token stops working at once.',
            confirm: 'Revoke token',
            run: () => revoke.mutate(),
          })
        }
      >
        Revoke
      </Button>
      <Confirm request={confirming} onClose={() => setConfirming(null)} />
    </li>
  )
}

import { createFileRoute } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'

import { Topic } from '@/components/page'
import { Secret } from '@/components/secret'
import { Button } from '@/components/ui/button'
import { CreateToken } from '@/features/create-token'
import { useHasRole } from '@/lib/access'

export const Route = createFileRoute('/_app/settings/agent')({ component: Agent })

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col items-start gap-2 [&>div]:self-stretch">
      <h3 className="font-medium">{title}</h3>
      {children}
    </li>
  )
}

function Agent() {
  const admin = useHasRole('admin')
  const [creating, setCreating] = useState(false)
  const endpoint = `${window.location.origin}/mcp`
  const command = `claude mcp add --transport http drainboard ${endpoint} --header "Authorization: Bearer YOUR_TOKEN"`
  const config = JSON.stringify(
    {
      mcpServers: {
        drainboard: { type: 'http', url: endpoint, headers: { Authorization: 'Bearer YOUR_TOKEN' } },
      },
    },
    null,
    2,
  )
  return (
    <Topic title="Connect an agent">
      <ol className="flex max-w-3xl list-inside flex-col gap-6">
        <Step title="Get a token">
          <p className="text-muted-foreground max-w-prose">
            The agent can do what the token's role allows. Pick viewer if it should only read.
          </p>
          {admin ? (
            <Button onClick={() => setCreating(true)}>Create token</Button>
          ) : (
            <p>Ask an admin to create one for you.</p>
          )}
        </Step>
        <Step title="Add Drainboard to Claude Code">
          <Secret value={command} what="command" />
        </Step>
        <Step title="Or add it to any other MCP client">
          <Secret value={config} what="configuration" />
        </Step>
      </ol>
      {creating && <CreateToken onClose={() => setCreating(false)} />}
    </Topic>
  )
}

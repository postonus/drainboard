import type { ErrorDetail } from '@/lib/api'
import { formatExact } from '@/lib/format'

const time = (ms: number) => new Date(ms).toISOString()

export function agentBrief({ group, stack, jobs }: ErrorDetail) {
  return [
    `# Fix a failing background job`,
    ``,
    `**Error:** ${group.message}`,
    ``,
    `- Job: \`${group.job}\``,
    `- Queue: \`${group.queue}\` on source \`${group.source}\``,
    `- Failures: ${formatExact(group.count)}, first ${time(group.firstAt)}, last ${time(group.lastAt)}`,
    `- Drainboard error id: ${group.id}`,
    ``,
    `## Stack`,
    ``,
    '```',
    stack || 'No stack was recorded.',
    '```',
    ``,
    `## Recent failed jobs`,
    ``,
    ...jobs.slice(0, 10).map((job) => `- \`${job.id}\` at ${time(job.at)}: ${job.message}`),
    ``,
    `## Task`,
    ``,
    `Find the root cause in the code that handles \`${group.job}\`. Fix it, and add a test that fails without the fix.`,
    `Do not retry the failed jobs until the fix is deployed.`,
    ``,
  ].join('\n')
}

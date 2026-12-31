import { createFileRoute } from '@tanstack/react-router'

import { JobPanel } from '@/features/job-panel'

export const Route = createFileRoute('/_app/queues/$source/$queue/jobs/$id')({ component: JobRoute })

function JobRoute() {
  const address = Route.useParams()
  const navigate = Route.useNavigate()
  return (
    <JobPanel
      key={address.id}
      address={address}
      onClose={() =>
        navigate({
          to: '/queues/$source/$queue',
          params: { source: address.source, queue: address.queue },
          search: (old) => old,
          resetScroll: false,
        })
      }
    />
  )
}

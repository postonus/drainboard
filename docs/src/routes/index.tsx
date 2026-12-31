import { createFileRoute, Link } from '@tanstack/react-router';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '@/lib/layout.shared';
import { gitConfig, siteUrl } from '@/lib/shared';

const description =
  'An open-source dashboard for BullMQ, pg-boss and any other job queue. Find what failed, fix the payload, run it again.';

export const Route = createFileRoute('/')({
  component: Home,
  head: () => ({
    meta: [{ title: 'Drainboard: every job queue on one board' }, { name: 'description', content: description }, { property: 'og:image', content: `${siteUrl}/overview-light.png` }],
  }),
});

const reasons = [
  {
    title: 'One bug, one line',
    text: 'Failures are grouped by cause, with the stack trace and every job they hit.',
    page: 'errors',
  },
  {
    title: 'Fix the payload, run it again',
    text: 'Edit a failed job in the browser and retry it. Secret fields stay hidden and intact.',
    page: 'actions',
  },
  {
    title: 'Your agent can use it too',
    text: 'MCP, a JSON command line and an OpenAPI contract, all limited by the role you give the token.',
    page: 'agents',
  },
];

function Home() {
  return (
    <HomeLayout {...baseOptions()}>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-14 px-4 py-14 md:py-20">
        <section className="flex flex-col items-start gap-6">
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance md:text-6xl">
            Every job queue on one board
          </h1>
          <p className="max-w-2xl text-lg text-pretty text-fd-muted-foreground">{description}</p>
          <pre className="max-w-full overflow-x-auto rounded-lg border bg-fd-card px-4 py-3 text-sm">
            <code>npx drainboard --demo</code>
          </pre>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/docs/$"
              params={{ _splat: 'quickstart' }}
              className="rounded-lg bg-fd-primary px-4 py-2.5 font-medium text-fd-primary-foreground"
            >
              Get started
            </Link>
            <a
              href={`https://github.com/${gitConfig.user}/${gitConfig.repo}`}
              className="rounded-lg border bg-fd-card px-4 py-2.5 font-medium"
            >
              View on GitHub
            </a>
          </div>
        </section>
        <picture className="overflow-hidden rounded-xl border">
          <img
            src="/overview-light.png"
            width={2720}
            height={1700}
            className="dark:hidden"
            alt="The Drainboard overview: throughput, sources, queues needing attention and new errors"
          />
          <img
            src="/overview-dark.png"
            width={2720}
            height={1700}
            className="hidden dark:block"
            alt="The Drainboard overview: throughput, sources, queues needing attention and new errors"
          />
        </picture>
        <section className="grid gap-8 md:grid-cols-3">
          {reasons.map((reason) => (
            <div key={reason.page} className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold">{reason.title}</h2>
              <p className="text-fd-muted-foreground">{reason.text}</p>
              <Link to="/docs/$" params={{ _splat: reason.page }} className="font-medium text-fd-primary underline">
                Read more
              </Link>
            </div>
          ))}
        </section>
        <p className="text-fd-muted-foreground">
          One small binary, built in Blood. Free under Apache-2.0. Currently in alpha.
        </p>
      </main>
    </HomeLayout>
  );
}

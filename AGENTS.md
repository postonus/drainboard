# Drainboard

A dashboard for job queues. The server is Blood, the dashboard is React, and `api/openapi.yaml` is the contract between them.

## Where things are

- `src/source.blood`: sends each call to the right queue system. `bullmq`, `pgboss`, `remote` (the HTTP protocol) and `demo` each implement `info`, `discover`, `snapshot`, `jobs`, `job`, `events`, `schedules` and `act`.
- `src/live.blood`: the collector that polls sources. `src/store.blood`: history, errors, accounts.
- `src/diagnose.blood`: the rules for what counts as a problem. The dashboard, the API and MCP all read its answer.
- `skills/drainboard/`: teaches an agent to find and fix queue problems with a token.
- `src/api.blood`: HTTP API. `src/agent.blood`: MCP. Both use the same functions, so roles and redaction hold in both.
- `src/gen/`: written by `tools/embed-*.mjs`. Do not edit.
- `web/`: the dashboard. `docs/`: the website. `tests/`: end-to-end tests against real workers.
- `adr/`: why things are the way they are. Read it before you change a default.

## Rules

- Change `api/openapi.yaml` first, then `pnpm api:types` in `web/`, then the server. The tests check every answer against the contract.
- No code comments. Names carry the what; a reason that is not obvious goes in `adr/`.
- Never read, write or log a payload without `src/redact.blood`.
- A new queue system needs a test that runs its real worker, like `tests/pgboss.test.mjs`.
- Blood is new. Run `blood guide TOPIC` and `blood show NAME` instead of guessing its syntax.

## Check your work

```sh
tools/check.sh
```

It builds, then runs the dashboard, end-to-end and docs checks at the same time, and ends with `check: PASS` or the log of what failed. If you have not set `TEST_REDIS_URL` and `TEST_POSTGRES_URL`, it starts its own Redis and Postgres and stops them after. The tests create and delete their own queues; never point them at real data.

## Docs site

Every page is a plain file, so hosting is free at any traffic. `pnpm run deploy` in `docs/` builds it and puts it on Cloudflare Pages as drainboard.pages.dev.

The film on the home page is a recording of the demo. Start `drainboard --demo` and run `node tools/film.mjs`.

## Release

Run `tools/version.sh 0.3.0`, commit, and push to `main`. When that version has no tag, the release workflow runs all checks, builds the binaries, the container image and the npm packages, publishes them and makes the tag.

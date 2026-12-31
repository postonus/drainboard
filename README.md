# Drainboard

Every job queue on one board. Find what failed, fix the payload, run it again.

![The Drainboard overview](https://drainboard.pages.dev/overview-light.png)

[Docs](https://drainboard.pages.dev)

```sh
npx drainboard --demo
```

Then open http://127.0.0.1:7777. To connect a real queue:

```sh
npx drainboard --source shop=bullmq+redis://127.0.0.1:6379
```

- **Works with BullMQ and pg-boss.** Any other queue can join through a [small HTTP protocol](https://drainboard.pages.dev/docs/sources/http).
- **Failures grouped by cause**, with stack traces and one-click retry.
- **Edit and retry** a job with a bad payload.
- **30 days of history** in one SQLite file: throughput, run time, wait time.
- **Made for agents too:** an MCP server that says what is wrong, why, and what is safe to fix, a JSON command line and an OpenAPI contract.
- **Sign-in, roles, API tokens and an audit log**, all free and open source.
- **One 11 MB binary** built in [Blood](https://github.com/anomalyco/blood).

## Alpha

Drainboard and Blood are both young. Drainboard listens on your own machine and changes nothing until you start it with `--allow-actions`. Begin with a staging queue. [What alpha means](https://drainboard.pages.dev/docs/limits).

## Build it yourself

You need [Blood](https://github.com/anomalyco/blood) 0.0.28, Clang, Node 24 and pnpm.

```sh
tools/build.sh
./drainboard --demo
```

## License

[Apache-2.0](LICENSE). Bundled work by others is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

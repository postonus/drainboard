# 1. The choices behind the first version

## Blood for the server

Go was the safe choice. We took Blood because it gives one small binary with SQLite, TLS and an HTTP server inside, and because a real product built in it is worth talking about. The cost is a pre-alpha compiler, so the defaults are careful: loopback only, read-only, AWS-LC for all cryptography.

## Eight shared states

Every queue system names its states differently. The board uses `waiting`, `active`, `delayed`, `retrying`, `blocked`, `completed`, `failed` and `cancelled`, so one screen fits all of them. `failed` means no attempts are left. A failure that will be tried again is `retrying` and is counted apart.

## BullMQ's own scripts for changes

BullMQ keeps a job in several Redis keys at once. Its Lua scripts are the only safe way to move one, so they are vendored per major version and picked from the version stored with each queue. Queues opened by a version older than 5.58 are read-only.

## The board polls

The server asks each source every two seconds and the browser asks the server. A failed poll repairs itself on the next one, and the load on a queue does not grow with the number of viewers.

## One SQLite connection per request

Blood's database handle cannot be shared between threads. Requests run on worker threads and each opens the database, which costs well under a millisecond in WAL mode.

## Redacted edits keep the stored value

People need to fix a payload without seeing its secrets. When an edit still says `[redacted]`, the server puts the stored value back.

## Numbers from outside are clamped

Blood stops the whole process when an integer overflows. Every number from a request, a queue or a source goes through `drainboard.sane` or a tighter limit before any arithmetic.

## Sign-in tries are counted per name

The HTTP library does not tell us the client's address, so tries are counted per name, in 4,096 fixed slots. Memory stays flat and nothing is ever evicted. The cost is that a stranger can keep a name locked out.

## Agents get a token, never a cookie

`/mcp` accepts only bearer tokens, so a web page cannot use somebody's sign-in to reach it.

## The film plays from memory

Cloudflare Pages ignores requests for part of a file, and Safari will not play a video without them. The home page fetches the whole film, under 1 MB, and plays it from memory.

# TaskMesh

Use TaskMesh to enqueue an uppercase job with BullMQ and inspect its state in Redis. The CLI supports producing and looking up jobs. The worker that returns the uppercase string is [planned](PROJECT.md#chat-b--resume-and-process).

## Queue a job

From this directory, use Node.js 26, pnpm and Docker Compose. The [Compose service](compose.yaml) binds Redis to `127.0.0.1:6379` and keeps data in a named volume.

```sh
pnpm install --frozen-lockfile
docker compose up -d redis
docker compose exec -T redis redis-cli ping
```

After `PONG`, run both commands against the local instance.

```sh
(
  export REDIS_URL=redis://127.0.0.1:6379
  job_id="$(pnpm --silent run enqueue 'hello taskmesh')" &&
    pnpm --silent run status "$job_id"
)
```

Expect a response like this on a producer-only instance. Your ID may differ.

```json
{"id":"1","state":"waiting","result":null}
```

Use `pnpm status <job-id>` to look up the job later. An unknown ID produces an error and a nonzero exit code. To stop the local instance and retain its data, run `docker compose down`.

## Connections and persistence

The queue name is `taskmesh`. The default connection is `redis://127.0.0.1:6379`. Set `REDIS_URL` for both commands to select the same remote host and database. Use `rediss://` for TLS. Keep credentials out of commands you share.

For a development handoff, save the job ID and next task in [ProjectMind](../projectmind/README.md). Follow the [two-session example](../../apps/documentation/README.md#try-a-two-session-handoff) to resume work on the same job.

## Development

[src/cli.ts](src/cli.ts) handles commands and the queue connection. [src/jobs.ts](src/jobs.ts) defines the job payload and parses Redis URLs. Run `pnpm test` here for [payload and connection tests](test/jobs.test.ts) without Redis. Use the example above for a live check.

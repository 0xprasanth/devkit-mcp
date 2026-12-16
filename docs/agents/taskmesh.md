# TaskMesh feature guide

[TaskMesh](../../packages/taskmesh/PROJECT.md) currently produces uppercase jobs and reads their status. The worker described in its second milestone is planned. A job can stay in `waiting` indefinitely without a worker.

## Follow a command

1. The [root scripts](../../package.json) pass `enqueue` or `status` to [apps/cli/index.ts](../../apps/cli/index.ts). That file imports [src/cli.ts](../../packages/taskmesh/src/cli.ts), which immediately runs `main()`. The [package scripts](../../packages/taskmesh/package.json) invoke the same module directly.
2. The CLI requires one nonblank argument, then loads BullMQ and opens queue `taskmesh`. [src/jobs.ts](../../packages/taskmesh/src/jobs.ts) owns the payload and connection options. Keep reusable logic there or in another side-effect-free module so tests can import it without starting the CLI.
3. `enqueue` adds `{ name: "uppercase", data: { text } }` to the queue and prints only the job ID. Validation trims for the blank check and preserves the original text. `status` fetches by ID and prints JSON with `id`, `state` and `result` from the job's return value. Unknown IDs fail.
4. Preserve stdout for scripts. Errors go to stderr, failed commands set exit code 1 and the queue closes in `finally`.

## Change a command or job

- For a new public command, update argument validation, usage text and the package and root scripts that expose it. Update the [usage guide](../../apps/documentation/README.md#run-taskmesh). The root import already forwards command arguments.
- Keep job names and payloads compatible with queued jobs. Reuse `connectionOptions()` for Redis URL parsing, credentials, database number and TLS. The producer adds `maxRetriesPerRequest: 1` when creating its queue.
- Extend [test/jobs.test.ts](../../packages/taskmesh/test/jobs.test.ts) for payload and URL rules. These tests require no Redis. Exercise the CLI in a subprocess for output, argument failures and exit codes.
- If implementing the [worker milestone](../../packages/taskmesh/PROJECT.md#chat-b--resume-and-process), use the existing queue and job shape, retain completed results for `status`, and close gracefully. Give live integration tests a unique queue and a timeout. Keep them opt-in and separate from the default `test/*.test.ts` glob.

## Live Redis check

Run from the repository root with Docker Compose and TaskMesh dependencies installed. If `docker compose` is unavailable and the standalone binary is installed, use `docker-compose` in both commands.

```sh
docker compose -f packages/taskmesh/compose.yaml up -d redis
docker compose -f packages/taskmesh/compose.yaml exec -T redis redis-cli ping
```

Wait for `PONG`. The following check adds a job to the local persistent queue. The subshell limits the Redis URL override to these two commands.

```sh
(
  export REDIS_URL=redis://127.0.0.1:6379
  job_id="$(pnpm --silent run enqueue 'hello taskmesh')" &&
    pnpm --silent run status "$job_id"
)
```

Check that the ID matches and the state is `waiting` on a producer-only instance. Preserve the [Compose](../../packages/taskmesh/compose.yaml) volume for handoffs.

For a cross-session test, the [Codex configuration](../../packages/taskmesh/.codex/config.toml) contains machine-specific absolute paths. Verify the server path, working directory and `PROJECTMIND_ROOT` locally. The TaskMesh database holds the development checkpoint. Redis holds the job itself. Resuming the original job requires the same Redis database and job ID.

# TaskMesh

TaskMesh is a TypeScript job runner. Its first milestone sends one uppercase job through BullMQ and Redis and uses ProjectMind to resume development in a fresh chat.

## Chat A — enqueue and inspect

Use Node.js 26, pnpm, and Docker Compose. Open TaskMesh at `packages/taskmesh` inside the devkit-mcp checkout so the project-local Codex MCP configuration points at this directory. ProjectMind stores development records in .projectmind/projectmind.sqlite. Move that hidden directory with the project to retain its handoff.

```sh
pnpm install --frozen-lockfile
docker compose up -d redis
pnpm test
pnpm enqueue "hello taskmesh"
pnpm status <printed-job-id>
```

The queue name is taskmesh. REDIS_URL defaults to redis://127.0.0.1:6379. Keep Redis running with its named volume. Once status shows waiting, mark the producer task done in ProjectMind and save a session with the job ID, exact verification command, and next step.

## Chat B — resume and process

Start a new chat and say “Resume TaskMesh using ProjectMind.” Read generate_handoff and recover the job ID and pending task. Implement a BullMQ worker for the uppercase job, using the shared Redis connection options. Return the uppercase string, retain completed jobs, and close gracefully on interruption. Add a pnpm worker script and a bounded real-Redis test with a unique queue name. Use the original job ID to verify the completed result is HELLO TASKMESH, then save the result in ProjectMind.

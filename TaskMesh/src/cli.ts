import { connectionOptions, uppercaseJob } from "./jobs.ts";

async function main() {
  const [command, argument, ...extra] = process.argv.slice(2);
  if ((command !== "enqueue" && command !== "status") || !argument?.trim() || extra.length) {
    throw new Error('Usage: pnpm enqueue "text" or pnpm status <job-id>');
  }

  const { Queue } = await import("bullmq");
  const queue = new Queue("taskmesh", {
    connection: { ...connectionOptions(), maxRetriesPerRequest: 1 },
  });
  queue.on("error", error => console.error(error.message));
  try {
    if (command === "enqueue") {
      const job = uppercaseJob(argument);
      const queued = await queue.add(job.name, job.data);
      console.log(queued.id);
      return;
    }

    const job = await queue.getJob(argument);
    if (!job) throw new Error(`Unknown job ID: ${argument}`);
    const state = await job.getState();
    console.log(JSON.stringify({ id: job.id, state, result: job.returnvalue }));
  } finally {
    await queue.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

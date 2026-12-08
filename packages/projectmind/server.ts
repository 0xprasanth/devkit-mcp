import { errorPayload } from "./src/errors.ts";

try {
  const { startServer } = await import("./server-runtime.ts");
  await startServer();
} catch (error) {
  console.error(JSON.stringify(errorPayload(error)));
  process.exitCode = 1;
}

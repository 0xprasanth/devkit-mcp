import { dispatch, isRepoLens } from "../../packages/repolens/src/commands.ts";

const [command, ...args] = process.argv.slice(2);
if (command === "repolens") {
  await dispatch(args, "pnpm repolens");
} else if (isRepoLens(command)) {
  await dispatch([command, ...args], "pnpm");
} else {
  await import("../../packages/taskmesh/src/cli.ts");
}

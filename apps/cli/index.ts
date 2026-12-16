if (process.argv[2] === "onboard") {
  const { run } = await import("../../packages/repolens/src/cli.ts");
  run(process.argv.slice(3));
} else {
  await import("../../packages/taskmesh/src/cli.ts");
}

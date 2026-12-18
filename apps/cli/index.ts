if (process.argv[2] === "onboard") {
  const { run } = await import("../../packages/repolens/src/cli.ts");
  run(process.argv.slice(3));
} else if (process.argv[2] === "dash") {
  const { dash } = await import("../../packages/repolens/src/dash.ts");
  dash(process.argv.slice(3));
} else if (["doctor", "diff", "compare", "hotspots", "watch", "context", "mcp", "impact", "tests", "why"].includes(process.argv[2])) {
  const { query } = await import("../../packages/repolens/src/query.ts");
  await query(process.argv[2], process.argv.slice(3));
} else {
  await import("../../packages/taskmesh/src/cli.ts");
}

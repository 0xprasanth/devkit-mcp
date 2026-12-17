import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const packageName = "@arp08/repolens";
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const compare = (a, b) => a.localeCompare(b, "en", { numeric: true });

/** Keep an intentional version bump, otherwise advance from the last stable npm release. */
export function planRelease(manifest, registry, runId) {
  if (manifest.name !== packageName || registry.name !== packageName) {
    throw new Error(`Expected package ${packageName} in both the manifest and npm response.`);
  }
  if (!/^\d+$/.test(runId)) throw new Error("Missing GitHub Actions run ID.");
  if (!stable.test(manifest.version)) throw new Error("Expected a stable package version.");

  const versions = registry.versions;
  const latest = Object.keys(versions).filter(v => stable.test(v)).sort(compare).at(-1);
  if (!latest) throw new Error("No stable npm release found. See RELEASING.md for first-time setup.");
  // GitHub keeps the run ID across retries, including a retry after an upload succeeded.
  if (Object.values(versions).some(v => v.repolensRunId === runId)) return null;

  const [major, minor, patch] = latest.split(".");
  const version = compare(manifest.version, latest) > 0
    ? manifest.version
    : `${major}.${minor}.${Number(patch) + 1}`;
  return { ...manifest, version, repolensRunId: runId };
}

if (import.meta.main) {
  const { GITHUB_OUTPUT, GITHUB_RUN_ID, GITHUB_REF } = process.env;
  if (!GITHUB_OUTPUT || GITHUB_REF !== "refs/heads/main-npm") {
    throw new Error("Run this step in the main-npm release workflow.");
  }
  const path = new URL("../package.json", import.meta.url);
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  const response = await fetch("https://registry.npmjs.org/@arp08%2frepolens", {
    headers: { Accept: "application/json", "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(30000)
  });
  if (response.status === 404) throw new Error("Publish the first RepoLens release manually. See RELEASING.md.");
  if (!response.ok) throw new Error(`npm registry lookup failed with HTTP ${response.status}.`);
  const plan = planRelease(manifest, await response.json(), GITHUB_RUN_ID);
  if (plan) {
    writeFileSync(path, JSON.stringify(plan, null, 2) + "\n");
    appendFileSync(GITHUB_OUTPUT, `version=${plan.version}\n`);
    console.log(`Preparing ${plan.name}@${plan.version}`);
  } else {
    console.log("This workflow run has already published a version. Skipping.");
  }
}

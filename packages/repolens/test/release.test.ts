import assert from "node:assert/strict";
import { test } from "node:test";
import { planRelease } from "../scripts/prepare-release.mjs";

const manifest = { name: "@arp08/repolens", version: "0.1.0" };
const registry = {
  name: manifest.name,
  versions: { "0.1.10": { repolensRunId: "101" }, "0.1.9": {}, "0.1.0": {}, "1.0.0-beta.1": {} }
};

test("a new release increments the highest stable patch even if the checkout is behind", () => {
  assert.equal(planRelease(manifest, registry, "103").version, "0.1.11");
  assert.equal(planRelease({ ...manifest, version: "0.2.0" }, registry, "104").version, "0.2.0");
  assert.equal(manifest.version, "0.1.0");
});

test("rerunning a published push skips it even after another release", () => {
  const published = planRelease(manifest, registry, "105");
  const versions = { ...registry.versions, [published.version]: published, "0.1.12": {} };
  assert.equal(planRelease(manifest, { ...registry, versions }, "105"), null);
});

test("release planning rejects incorrect scopes, malformed metadata and unstable manifest versions", () => {
  assert.throws(() => planRelease({ ...manifest, name: "repolens" }, registry, "101"), /package/);
  assert.throws(() => planRelease(manifest, { ...registry, name: "repolens" }, "102"), /package/);
  assert.throws(() => planRelease(manifest, { name: manifest.name, versions: {} }, "102"), /stable/);
  assert.throws(() => planRelease({ ...manifest, version: "0.1.0-rc.1" }, registry, "102"), /stable/);
  assert.throws(() => planRelease(manifest, registry, undefined), /run ID/);
});

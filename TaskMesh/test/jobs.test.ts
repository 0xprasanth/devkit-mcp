import { test } from "node:test";
import assert from "node:assert/strict";
import { uppercaseJob, connectionOptions } from "../src/jobs.ts";

test("enqueue preserves the payload and rejects blank input", () => {
  assert.deepEqual(uppercaseJob(" hello "), { name: "uppercase", data: { text: " hello " } });
  assert.throws(() => uppercaseJob("  "), /nonblank/);
});

test("producer and worker can use the same Redis connection options", () => {
  const options = connectionOptions("rediss://user:p%40ss@localhost:6380/2");
  assert.equal(options.db, 2);
  assert.equal(options.password, "p@ss");
  assert.equal(options.port, 6380);
  assert.deepEqual(options.tls, {});
  assert.throws(() => connectionOptions("http://localhost"));
});

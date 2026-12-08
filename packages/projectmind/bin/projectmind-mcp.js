#!/usr/bin/env node

// Installed launches belong to the project that invokes the executable.
process.env.PROJECTMIND_ROOT ??= process.cwd();
await import("../dist/server.js");

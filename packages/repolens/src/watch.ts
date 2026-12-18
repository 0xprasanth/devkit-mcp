import { createHash } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { settings } from "./config.ts";
import { analyze, type ScanCache } from "./analyze.ts";
import { html, markdown } from "./render.ts";
import { scan } from "./scan.ts";

function fingerprint(root: string) {
  const hash = createHash("sha256");
  const config = settings(root);
  hash.update(JSON.stringify(config));
  for (const path of scan(root, undefined, [], config.exclude)) {
    const stats = statSync(join(root, path), { throwIfNoEntry: false });
    hash.update(JSON.stringify([path, stats?.size, stats?.mtimeMs]));
  }
  return hash.digest("hex");
}

export function liveReport(root: string) {
  const cache: ScanCache = { sources: new Map() };
  let version = fingerprint(root);
  let report = analyze(root, undefined, cache);
  return (path: string) => {
    if (!["/", "/version", "/ONBOARDING.md"].includes(path)) return;
    const next = fingerprint(root);
    if (next !== version) {
      report = analyze(root, undefined, cache);
      version = next;
    }
    if (path === "/version") return { type: "text/plain", body: version };
    if (path === "/ONBOARDING.md") return { type: "text/markdown", body: markdown(report) };
    const script = `<script>
      setInterval(async () => {
        try {
          const response = await fetch("/version");
          if (!response.ok) throw new Error();
          if (await response.text() !== "${version}") location.reload();
        } catch { document.getElementById("warnings").textContent = "Live refresh disconnected."; }
      }, 2000);
    </script>`;
    return { type: "text/html", body: html(report)
      .replace("default-src 'none'", "default-src 'none'; connect-src 'self'")
      .replace("</body>", script + "</body>") };
  };
}

export function watchProject(args: string[]) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
    help: { type: "boolean", short: "h" }, port: { type: "string", default: "0" }
  }});
  const help = "Usage: repolens watch [directory] [--port 8080]";
  if (values.help) return console.log(help);
  if (positionals.length > 1 || !/^\d{1,5}$/.test(values.port) || Number(values.port) > 65535) throw new Error(help);
  const serve = liveReport(realpathSync(positionals[0] ?? "."));
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    if (req.method !== "GET" || req.headers.host !== "127.0.0.1:" + req.socket.localPort) {
      res.writeHead(403).end();
      return;
    }
    try {
      const result = serve(req.url ?? "");
      if (!result) res.writeHead(404).end();
      else res.writeHead(200, { "Content-Type": result.type + "; charset=utf-8" }).end(result.body);
    } catch {
      res.writeHead(503).end("Scan failed. Check the project directory.");
    }
  });
  server.on("error", error => { console.error(error.message); process.exitCode = 1; });
  server.listen(Number(values.port), "127.0.0.1", () => {
    const address = server.address();
    if (address && typeof address === "object") console.log(`RepoLens live at http://127.0.0.1:${address.port}/`);
  });
}

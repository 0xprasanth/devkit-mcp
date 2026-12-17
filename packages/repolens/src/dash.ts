import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

export function dash(args: string[], launcher = "pnpm") {
  const usage = `Usage: ${launcher} dash [report-folder]
  Open the local index.html in ./repolens-report by default.
  -o, --out    Specify the report folder instead of a positional argument
  -h, --help   Show this help`;

  try {
    const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
      out: { type: "string", short: "o" }, help: { type: "boolean", short: "h" }
    }});
    if (values.help) return console.log(usage);
    const folder = values.out ?? positionals[0] ?? "repolens-report";
    if (!folder || positionals.length > 1 || (values.out !== undefined && positionals.length)) {
      throw new Error(usage);
    }
    const file = resolve(folder, "index.html");
    if (!statSync(file, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`No report at ${file}. Run ${launcher} onboard <directory> first or pass the report folder to ${launcher} dash.`);
    }

    const url = pathToFileURL(file).href;
    const [command, ...parameters] = process.platform === "win32"
      ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
      : [process.platform === "darwin" ? "open" : "xdg-open", url];
    const result = spawnSync(command, parameters, { stdio: "inherit" });
    if (result.error || result.status !== 0) {
      throw new Error(`Could not launch the browser with ${command}. Open ${file} manually.`);
    }
    console.log(`Opened ${file}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (import.meta.main) dash(process.argv.slice(2));

// Two isolated hubs, one stream of real Flow checkpoints. No hosted connection.
import { strict as assert } from "node:assert";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Checkpoint } from "../console-ui/src/sections/ChangeReview.js" with { "resolution-mode": "import" };
import type { AddressInfo } from "node:net";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
function revision() {
  assert.equal(git("status", "--porcelain", "--", "console-core", "console-server"), "",
    "Commit engine and server changes before measuring this revision");
  return git("rev-parse", "HEAD").trim();
}

async function compare() {
  const { ChangeReview, compareRecovery } = await import("../console-ui/src/sections/ChangeReview.js");
  const [baseRef, output] = process.argv.slice(2);
  assert(baseRef && output && !baseRef.startsWith("-"), "Provide the Git base and a new output HTML path");
  const base = git("rev-parse", "--verify", baseRef + "^{commit}").trim();
  const head = revision();
  const files = git("diff", "--no-renames", "--numstat", "-z", base, head, "--")
    .split("\0").filter(Boolean).map(row => {
      const [added, removed, ...path] = row.split("\t");
      return { path: path.join("\t"), added, removed };
    });
  // Build from the selected checkout so a stale dist cannot pass for HEAD.
  execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  const { createConsoleHubServer } = require("../console-server/dist/src/console-foundation/console-hub-server.js");
  const dir = mkdtempSync(join(tmpdir(), "console-comparison-"));
  const hubs: ReturnType<typeof createConsoleHubServer>[] = [];
  try {
    async function open(name: string) {
      const root = join(dir, name);
      mkdirSync(root);
      const server = createConsoleHubServer({ rootDir: root, kontourRoot: root, port: 0 });
      hubs.push(server);
      await new Promise<void>(resolve => server.listen({ host: "127.0.0.1", port: 0 }, resolve));
      return "http://127.0.0.1:" + (server.server.address() as AddressInfo).port;
    }
    const { stdout } = await promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/golden-demo.ts"], {
      env: { ...process.env, KONTOUR_HUB_URL: await open("candidate"), KONTOUR_BASELINE_HUB_URL: await open("baseline") },
    });
    const checks: Checkpoint[] = stdout.split("\n").filter(line => line.startsWith("CHECK ")).map(line => JSON.parse(line.slice(6)));
    assert.equal(checks.length, 5);
    assert.equal(revision(), head, "Checkout changed during the comparison");
    const result = renderToStaticMarkup(createElement(ChangeReview, {
      problem: "Is the team still blocked after the retry?",
      request: "Show the current step after a failed check is fixed. Keep the earlier failure in the history.",
      baseline: "Console 2.10.0", base, head, files, checks,
      limitation: "This replay used one local task with sample evidence. Check concurrent runs before release. Nothing was published.",
      example: "Flow 6.0.1 · Survey 9.2.1 · Surface 6.3.0",
    }));
    const css = readFileSync(require.resolve("@kontourai/ui/tokens.css"), "utf8") +
      readFileSync("console-ui/src/sections/change-review.css", "utf8");
    writeFileSync(output, '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Console · Change review</title><style>' +
      css + "</style><body>" + result + "</body></html>", { flag: "wx", mode: 0o600 });
    console.log(checks);
    if (!compareRecovery(checks).recovered) process.exitCode = 1;
  } finally {
    await Promise.all(hubs.map(hub => new Promise<void>(resolve => hub.close(resolve))));
    rmSync(dir, { recursive: true, force: true });
  }
}
compare().catch(error => { console.error(error); process.exitCode = 1; });

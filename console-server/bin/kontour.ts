#!/usr/bin/env node

const {
  DEFAULT_HOST,
  DEFAULT_PORT,
  createReviewServer, createExampleReviewServer, resolveUiDistDir,
  createConsoleHubServer
} = require("../src/console-foundation/console-hub-server");
const path = require("node:path");
const { DEFAULT_CONSOLE_RUNTIME_ROOT } = require("../src/console-foundation/runtime-root");
import type { ConsoleHubServer } from "../src/console-foundation";

interface ServeOptions {
  host: string;
  port: number;
  kontourRoot?: string;
  serveUi: boolean;
}

function main(argv: string[]) {
  const command = argv[2] || "help";
  if (command === "review") {
    void review(argv.slice(3)).catch(() => {
      console.error("Use kontour review --demo or supply one valid snapshot on stdin. Build the Console UI first.");
      process.exitCode = 2;
    });
    return;
  }
  if (command === "serve") {
    serve(parseServeOptions(argv.slice(3)));
    return;
  }

  printUsage();
  process.exitCode = command === "help" || command === "--help" || command === "-h" ? 0 : 2;
}

async function review(args: string[]) {
  const demo = args.length === 1 && args[0] === "--demo";
  if (!require("node:fs").existsSync(path.join(resolveUiDistDir({}), "index.html"))) throw new Error();
  if (!demo && (args.length || process.stdin.isTTY)) throw new Error();
  const server: import("node:http").Server = demo ? createExampleReviewServer() : createReviewServer(await readSnapshot());
  server.listen(0, DEFAULT_HOST, () => {
    const address = server.address();
    if (address && typeof address !== "string") console.log("Local Console review · http://" + DEFAULT_HOST + ":" + address.port + "/review");
  });
}

async function readSnapshot() {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 256 * 1024) throw new Error();
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function serve(options: ServeOptions): void {
  const app = createConsoleHubServer({
    rootDir: repoRoot(),
    kontourRoot: options.kontourRoot,
    host: options.host,
    port: options.port,
    serveUi: options.serveUi
  });
  app.listen({}, () => {
    const address = app.server.address();
    const resolved = address as ReturnType<ConsoleHubServer["server"]["address"]>;
    if (!resolved || typeof resolved === "string") return;
    const hubUrl = `http://${resolved.address}:${resolved.port}`;
    console.log(`Kontour local hub: ${hubUrl}`);
    if (options.serveUi) {
      console.log(`Console UI:        ${hubUrl}/`);
    }
    console.log("POST /records  GET /state  GET /inspect  GET /events  GET /stream SSE");
    if (!options.serveUi) {
      console.log("UI serving disabled (--no-ui)");
    }
  });
}

function repoRoot() {
  return process.env.KONTOUR_REPO_ROOT
    ? path.resolve(process.cwd(), process.env.KONTOUR_REPO_ROOT)
    : process.cwd();
}

function parseServeOptions(args: string[]): ServeOptions {
  const options: ServeOptions = {
    host: process.env.CONSOLE_HOST || DEFAULT_HOST,
    port: process.env.CONSOLE_PORT ? Number(process.env.CONSOLE_PORT) : DEFAULT_PORT,
    serveUi: process.env.CONSOLE_SERVE_UI !== "0"
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--host") {
      options.host = requiredValue(args, index, arg);
      index += 1;
    } else if (arg === "--port") {
      options.port = Number(requiredValue(args, index, arg));
      index += 1;
    } else if (arg === "--kontour-root") {
      options.kontourRoot = requiredValue(args, index, arg);
      index += 1;
    } else if (arg === "--no-ui") {
      options.serveUi = false;
    } else if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else {
      console.error(`Unknown option: ${arg}`);
      printUsage();
      process.exit(2);
    }
  }

  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) {
    console.error("--port must be an integer from 0 to 65535");
    process.exit(2);
  }

  return options;
}

function requiredValue(args: string[], index: number, label: string): string {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    console.error(`${label} requires a value`);
    process.exit(2);
  }
  return value;
}

function printUsage() {
  console.error(`Usage: kontour serve [--host 127.0.0.1] [--port 3737] [--kontour-root ${DEFAULT_CONSOLE_RUNTIME_ROOT}] [--no-ui]`);
  console.error("       kontour review --demo");
  console.error("       kontour review < snapshot.json");
  console.error("Deprecated suite entry point: install @kontourai/cli and use `kontour console serve`. This legacy alias will not be removed before Console 3.0.");
}

main(process.argv);

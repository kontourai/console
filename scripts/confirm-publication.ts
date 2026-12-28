import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

// Only reads may be retried. Registry metadata and archive downloads propagate separately.
export async function confirmPublication(
  name: string, version: string, commit: string,
  request = fetch, pause: (ms: number) => Promise<void> = wait, attempts = 25,
) {
  const registry = "https://registry.npmjs.org/";
  const manifest = registry + name.replace("/", "%2f") + "/" + version;
  const archive = registry + name + "/-/" + name.split("/")[1] + "-" + version + ".tgz";
  const get = async (url: string) => {
    const response = await request(url, {
      redirect: "error", signal: AbortSignal.timeout(15000), headers: { "cache-control": "no-cache" },
    });
    if (response.status === 404) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) throw new Error(`npm registry returned HTTP ${response.status}`);
    return response;
  };
  for (let i = 0; i < attempts; i++) {
    if (i) await pause(30000);
    const response = await get(manifest);
    if (!response) continue;
    const metadata = await response.json();
    if (metadata.name !== name || metadata.version !== version || !commit || metadata.gitHead !== commit ||
        metadata.dist?.tarball !== archive || !metadata.dist?.integrity?.startsWith("sha512-")) {
      throw new Error("Registry metadata does not match the release target");
    }
    const tarball = await get(archive);
    if (!tarball) continue;
    const digest = createHash("sha512").update(Buffer.from(await tarball.arrayBuffer())).digest("base64");
    if (metadata.dist.integrity !== "sha512-" + digest) throw new Error("Registry archive integrity mismatch");
    return;
  }
  throw new Error(`${name}@${version} could not be confirmed on npm. Check registry visibility before any retry.`);
}

// npm may reduce several OIDC failures to ENEEDAUTH. Never echo debug lines, URLs or response bodies.
export function publishDiagnostic(log: string) {
  if (/oidc (Failed to fetch id_token|Skipped because incorrect permissions)/.test(log)) return "GitHub identity unavailable";
  const exchange = log.match(/POST (\d{3}) https:\/\/registry\.npmjs\.org\/-\/npm\/v1\/oidc\/token\/exchange\/package\//);
  if (exchange && !exchange[1].startsWith("2")) return `npm identity exchange returned HTTP ${exchange[1]}`;
  if (log.includes("oidc Failed token exchange")) return "npm identity exchange failed";
  if (log.includes("oidc Successfully retrieved and set token")) return "Publish failed after identity exchange";
  return "Publish failed without a confirmed identity exchange";
}

if (require.main === module) {
  if (process.argv[2] === "diagnose") {
    const directory = process.argv[3];
    for (const file of readdirSync(directory).filter(f => f.endsWith("-debug-0.log"))) {
      console.error(publishDiagnostic(readFileSync(join(directory, file), "utf8")));
    }
  } else {
    const { name, version } = JSON.parse(readFileSync(process.env.PACKAGE_MANIFEST!, "utf8"));
    confirmPublication(name, version, process.env.TARGET_SHA ?? "").then(() => {
      console.log(`Confirmed ${name}@${version} on npm`);
    }).catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  }
}

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createHash } from "node:crypto";
import { confirmPublication, publishDiagnostic } from "./confirm-publication";

const workflowDirectory = path.join(__dirname, "..", ".github", "workflows");
const workflowPath = path.join(workflowDirectory, "publish-npm.yml");
const releaseWorkflowPath = path.join(__dirname, "..", ".github", "workflows", "release-please.yml");
const resolverPath = path.join(__dirname, "resolve-release-target.sh");

test("primary npm publish path fails closed and confirms the released version", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const primary = workflow.slice(
    workflow.indexOf("- name: Check Published Version"),
    workflow.indexOf("- name: Publish console-telemetry"),
  );

  assert.match(primary, /npm view "\$\{PACKAGE_NAME\}" versions --json/);
  assert.match(primary, /grep -Fq "E404"/);
  assert.match(primary, /grep -Eq "\(is not in this registry\|Not found\)"/);
  assert.match(primary, /npm publish --workspace "\$\{PACKAGE_WORKSPACE\}" --access public --provenance/);
  const verify = primary.slice(primary.indexOf("- name: Verify Public Archive"));
  assert.match(verify, /TARGET_SHA: .*needs.gate.outputs.target_sha/);
  assert.match(verify, /run: node --import tsx \.\.\/console-main\/scripts\/confirm-publication\.ts/);
  assert.doesNotMatch(verify, /npm publish|if:|continue-on-error/);
  assert.match(primary, /trap .*confirm-publication\.ts diagnose .* ERR/);
  assert.match(primary, /if: steps.published.outputs.published != 'true'/);

  assert.doesNotMatch(primary, /elif npm publish/);
  assert.doesNotMatch(primary, /::warning::Could not publish/);
  assert.doesNotMatch(primary, /npm bootstrap required/);
});

test("Core is a first-class release and every dependent target verifies its exact public dependency", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  assert.match(workflow, /target_tag:/);
  assert.match(workflow, /resolve-release-target\.sh/);
  assert.match(workflow, /Verify Target Core Dependency Is Public/);
  // console#264 (Route A): the gate must execute main's (fixable) copy of the
  // policy script, never the immutable tag's own frozen copy, so a policy fix
  // lands retroactively for already-tagged releases.
  assert.match(workflow, /node --import tsx \.\.\/console-main\/scripts\/verify-cli-core-release\.ts/);
  assert.doesNotMatch(workflow, /run: node --import tsx scripts\/verify-cli-core-release\.ts/);
});

test("publish job sources release-policy scripts from a separate current-main checkout while manifests stay tag-authoritative", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const publishJob = workflow.slice(workflow.indexOf("\n  publish:\n"));

  assert.match(publishJob, /name: Checkout Main Release-Policy Scripts[\s\S]*?ref: main/);
  assert.match(publishJob, /name: Checkout Main Release-Policy Scripts[\s\S]*?path: console-main/);
  // The main checkout must never become the working directory for a step that
  // reads package manifests — every job step keeps reading from the tag
  // checkout (`console`).
  assert.doesNotMatch(publishJob, /working-directory: console-main/);
  assert.match(publishJob, /working-directory: console\n/);
});

test("tag ancestry is checked against an authoritative main ref with complete history", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const ancestry = workflow.slice(
    workflow.indexOf("  gate:"),
    workflow.indexOf("  verify:"),
  );
  const resolver = await readFile(resolverPath, "utf8");

  assert.match(resolver, /git fetch --no-tags origin \+refs\/heads\/main:refs\/remotes\/origin\/main/);
  assert.match(resolver, /TARGET_SHA=\$\(git rev-parse "refs\/tags\/\$\{TARGET_TAG\}\^\{commit\}"\)/);
  assert.match(resolver, /git merge-base --is-ancestor "\$\{TARGET_SHA\}" refs\/remotes\/origin\/main/);
  assert.doesNotMatch(resolver, /GITHUB_SHA|FETCH_HEAD/);
  assert.match(ancestry, /permissions:\n      contents: read/);
});

test("current workflow definition requires an explicit immutable target tag", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const invocation = workflow.slice(workflow.indexOf("on:"), workflow.indexOf("permissions:"));

  assert.match(invocation, /workflow_call:[\s\S]*target_tag:[\s\S]*required: true/);
  assert.doesNotMatch(invocation, /workflow_dispatch:/);
  assert.doesNotMatch(invocation, /push:/);
  assert.match(workflow, /Verify Current Main Workflow Definition/);
  assert.match(workflow, /if \[ "\$\{GITHUB_REF\}" != "refs\/heads\/main" \]/);
  assert.match(workflow, /ref: \$\{\{ needs\.gate\.outputs\.target_sha \}\}/);
  assert.doesNotMatch(workflow, /ref: \$\{\{ inputs\.target_tag \}\}/);
});

test("automatic releases and retries share one trusted-publisher workflow identity", async () => {
  const [publisher, release] = await Promise.all([
    readFile(workflowPath, "utf8"),
    readFile(releaseWorkflowPath, "utf8"),
  ]);
  const publisherInvocation = publisher.slice(publisher.indexOf("on:"), publisher.indexOf("permissions:"));
  const releaseInvocation = release.slice(release.indexOf("on:"), release.indexOf("permissions:"));
  const retry = release.slice(release.indexOf("  retry-publish:"), release.indexOf("  publish-core:"));

  assert.doesNotMatch(publisherInvocation, /workflow_dispatch:/);
  assert.match(releaseInvocation, /workflow_dispatch:[\s\S]*target_tag:[\s\S]*required: false/);
  assert.match(release, /release-please:\n    if: github\.event_name == 'push' \|\| inputs\.target_tag == ''/);
  assert.match(retry, /if: github\.event_name == 'workflow_dispatch' && inputs\.target_tag != ''/);
  assert.match(retry, /uses: \.\/\.github\/workflows\/publish-npm\.yml/);
  assert.match(retry, /target_tag: \$\{\{ inputs\.target_tag \}\}/);
  assert.match(retry, /permissions:\n      contents: read\n      id-token: write/);
  assert.match(publisher, /publish:\n    needs: \[gate, verify\][\s\S]*permissions:\n      contents: read\n      id-token: write/);

  const callers: string[] = [];
  for (const name of await readdir(workflowDirectory)) {
    if (!/\.ya?ml$/.test(name) || name === "publish-npm.yml") continue;
    const candidate = await readFile(path.join(workflowDirectory, name), "utf8");
    if (candidate.includes("uses: ./.github/workflows/publish-npm.yml")) callers.push(name);
  }
  assert.deepEqual(callers, ["release-please.yml"], "release-please.yml must be the only caller identity for npm publishing");
});

test("exact tag fixture sanitizes inherited Git state and rejects a branch replacing a removed tag", () => {
  const root = mkdtempSync(path.join(tmpdir(), "console-release-target-"));
  const remote = path.join(root, "remote.git");
  const source = path.join(root, "source");
  const checkout = path.join(root, "checkout");
  const hostileEnvironment: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_DIR: path.join(root, "caller.git"),
    GIT_WORK_TREE: path.join(root, "caller-worktree"),
    GIT_PREFIX: "caller-prefix/",
    GIT_INDEX_FILE: path.join(root, "caller-index"),
    GIT_OBJECT_DIRECTORY: path.join(root, "caller-objects"),
  };
  const childEnvironment = Object.fromEntries(Object.entries(hostileEnvironment).filter(([key]) => !key.startsWith("GIT_")));
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", env: childEnvironment }).trim();
  try {
    mkdirSync(source);
    git(root, "init", "--bare", remote);
    git(source, "init", "-b", "main");
    git(source, "config", "user.email", "fixture@example.test");
    git(source, "config", "user.name", "Fixture");
    writeFileSync(path.join(source, "package.json"), JSON.stringify({ name: "@kontourai/console", version: "1.2.3" }));
    git(source, "add", "."); git(source, "commit", "-m", "release");
    git(source, "remote", "add", "origin", remote); git(source, "push", "-u", "origin", "main");
    git(source, "tag", "v1.2.3"); git(source, "push", "origin", "refs/tags/v1.2.3");
    git(root, "clone", "--branch", "main", remote, checkout);
    const output = path.join(root, "output");
    execFileSync("bash", [resolverPath, "v1.2.3"], { cwd: checkout, env: { ...childEnvironment, GITHUB_OUTPUT: output } });
    assert.match(require("node:fs").readFileSync(output, "utf8"), /^target_sha=[0-9a-f]{40}$/m);

    git(source, "push", "origin", ":refs/tags/v1.2.3");
    git(source, "branch", "v1.2.3"); git(source, "push", "origin", "refs/heads/v1.2.3");
    git(checkout, "tag", "-d", "v1.2.3"); git(checkout, "checkout", "main");
    const rejected = spawnSync("bash", [resolverPath, "v1.2.3"], { cwd: checkout, encoding: "utf8", env: childEnvironment });
    assert.notEqual(rejected.status, 0, "a same-named branch must not replace a missing exact tag");
    assert.doesNotMatch(`${rejected.stdout}${rejected.stderr}`, /target_sha=/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("publish retries queue by immutable target and never cancel in progress", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const concurrency = workflow.slice(workflow.indexOf("concurrency:"), workflow.indexOf("jobs:"));

  assert.match(concurrency, /group: publish-npm-\$\{\{ inputs\.target_tag \}\}/);
  assert.match(concurrency, /cancel-in-progress: false/);
});

test("target-tag authority is used for package-specific release gates", async () => {
  const workflow = await readFile(workflowPath, "utf8");

  assert.match(workflow, /TARGET_TAG: \$\{\{ inputs\.target_tag \}\}/);
  const coreGate = workflow.slice(workflow.indexOf("- name: Verify Target Core Dependency Is Public"), workflow.indexOf("- name: Publish\n"));
  assert.match(coreGate, /PACKAGE_MANIFEST: \$\{\{ needs\.gate\.outputs\.manifest \}\}/);
  assert.match(coreGate, /node --import tsx \.\.\/console-main\/scripts\/verify-cli-core-release\.ts/);
  assert.doesNotMatch(coreGate, /^\s+if:/m, "automatic and retry targets must all execute the Core gate");
  assert.ok(coreGate.length > 0, "Core validation must precede Publish");
  assert.match(workflow, /if: startsWith\(inputs\.target_tag, 'v'\)/);
  assert.doesNotMatch(workflow, /startsWith\(github\.ref/);
  assert.doesNotMatch(workflow, /GITHUB_REF_NAME/);
});

const testManifest = {
  name: "@example/tool", version: "1.2.3", gitHead: "abc",
  dist: {
    tarball: "https://registry.npmjs.org/@example/tool/-/tool-1.2.3.tgz",
    integrity: "sha512-" + createHash("sha512").update("archive").digest("base64"),
  },
};

test("publication tolerates delayed metadata and downloads using only public registry reads", async () => {
  const reads: string[] = [];
  const delays: number[] = [];
  const replies = [new Response(null, { status: 404 }), Response.json(testManifest),
    new Response(null, { status: 404 }), Response.json(testManifest), new Response("archive")];
  await confirmPublication(testManifest.name, testManifest.version, "abc", async (url, init) => {
    assert.equal(init?.method ?? "GET", "GET");
    assert.equal(init?.redirect, "error");
    reads.push(String(url));
    return replies.shift()!;
  }, async ms => { delays.push(ms); }, 3);
  const manifest = "https://registry.npmjs.org/@example%2ftool/1.2.3";
  assert.deepEqual(reads, [manifest, manifest, testManifest.dist.tarball, manifest, testManifest.dist.tarball]);
  assert.deepEqual(delays, [30000, 30000]);
});

test("only absence retries, with bounded waits and no fallback for a different target", async () => {
  let calls = 0;
  const verify = (...results: Response[]) => confirmPublication(testManifest.name, testManifest.version, "abc",
    async () => { calls++; return results.shift()!; }, async () => {}, 2);
  await assert.rejects(verify(new Response(null, { status: 404 }), new Response(null, { status: 404 })), /could not be confirmed/);
  assert.equal(calls, 2);
  await assert.rejects(verify(new Response(null, { status: 403 })), /HTTP 403/);
  await assert.rejects(verify(Response.json({ ...testManifest, gitHead: "other" })), /metadata/);
  await assert.rejects(verify(Response.json({ ...testManifest, dist: { ...testManifest.dist, tarball: "https://example.org" } })), /metadata/);
  await assert.rejects(verify(Response.json(testManifest), new Response("corrupt")), /integrity/);
  assert.equal(calls, 7);
});

test("publish diagnostics never echo URLs, tokens or provider messages", () => {
  assert.equal(publishDiagnostic("oidc Failed to fetch id_token secret"), "GitHub identity unavailable");
  assert.equal(publishDiagnostic("POST 403 https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/private?secret"),
    "npm identity exchange returned HTTP 403");
  assert.equal(publishDiagnostic("oidc Failed token exchange request with body message: secret"), "npm identity exchange failed");
  assert.equal(publishDiagnostic("oidc Successfully retrieved and set token secret"), "Publish failed after identity exchange");
  assert.doesNotMatch(publishDiagnostic("unrecognized secret"), /secret/);
});

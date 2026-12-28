#!/usr/bin/env -S node --import tsx
// Use a fresh, local demo hub. The observations are fictional. The bridge reads
// Flow's own run files, and every checkpoint must match before we describe it.
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";

const releases = [
  "@kontourai/flow@6.0.1",
  "@kontourai/survey@9.2.1",
  "@kontourai/surface@6.3.0",
];
type Outcome = { gate_id: string; status: string; evidence_refs: string[] };
type Run = { current_step: string; status: string; gate_outcomes: Outcome[] };

async function demo(dir: string) {
  function origin(value: string) {
    const hub = new URL(value);
    assert(["localhost", "127.0.0.1", "[::1]"].includes(hub.hostname) && hub.protocol === "http:"
      && !hub.username && !hub.password && hub.href === hub.origin + "/", "Use a local demo hub origin");
    return hub;
  }
  const hub = origin(process.env.KONTOUR_HUB_URL ?? "http://127.0.0.1:3737");
  const baseline = process.env.KONTOUR_BASELINE_HUB_URL ? origin(process.env.KONTOUR_BASELINE_HUB_URL) : undefined;
  async function readHub(target = hub) {
    const response = await fetch(new URL("/state", target), { redirect: "error", signal: AbortSignal.timeout(5000) });
    assert(response.ok, "Could not read the demo hub");
    return await response.json() as { source: { acceptedEventCount: number }; pipeline?: { runId: string; currentStageId: string; edges: { kind: string }[]; stages: { id: string; status: string }[] } };
  }
  assert.equal((await readHub()).source.acceptedEventCount, 0, "Use an empty local demo hub");
  if (baseline) {
    assert.notEqual(baseline.origin, hub.origin);
    assert.equal((await readHub(baseline)).source.acceptedEventCount, 0, "Use a fresh comparison hub");
    releases.push("@kontourai/console@2.10.0");
  }
  writeFileSync(join(dir, "package.json"), '{"private":true}');
  execFileSync("npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit", "--save-exact", ...releases], { cwd: dir });
  // Resolve ESM-only exports from the isolated install, even when this
  // repository is compiled as CommonJS.
  const adapter = join(dir, "sample.mjs");
  writeFileSync(adapter, [
    'export { SurveyInputBuilder, buildSurveyTrustBundle } from "@kontourai/survey";',
    'export { validateTrustBundle } from "@kontourai/surface";',
  ].join("\n"));
  const { SurveyInputBuilder, buildSurveyTrustBundle, validateTrustBundle } = await import(pathToFileURL(adapter).href);

  function run(bin: string, args: string[]) {
    return execFileSync(process.execPath, [bin, ...args], {
      cwd: dir, encoding: "utf8", env: { HOME: dir, PATH: process.env.PATH, NO_COLOR: "1" },
    });
  }
  const flow = (...args: string[]) => run(join(dir, "node_modules/@kontourai/flow/dist/cli.js"), args);
  const state = (): Run => JSON.parse(readFileSync(join(dir, ".kontourai/flow/runs/demo/state.json"), "utf8"));

  async function checkpoint(gate: string, expected: string, next: string) {
    flow("evaluate", "demo");
    const current = state();
    const outcome = current.gate_outcomes.find(item => item.gate_id === gate + "-gate");
    assert(outcome, "Missing gate outcome");
    assert.equal(outcome?.status, expected, gate);
    assert.equal(current.current_step, next);
    const delivery = run(join(__dirname, "../console-server/dist/bin/kontour-flow-bridge.js"), [
      "--no-local",
      "--flow-root", ".kontourai/flow", "--hub", hub.origin, "--scope", "demo", "--scope-label", "Checkout",
    ]);
    assert.match(delivery, /[1-9]\d* accepted, \d+ duplicate, 0 failed\)/, "No new events accepted. Use an empty local hub.");
    const { pipeline } = await readHub();
    assert.equal(pipeline?.runId, "run-demo");
    if (!baseline) assert.equal(pipeline.currentStageId, next, "Console and Flow disagree");
    const stage = pipeline.stages.find(item => item.id === gate);
    if (!baseline) assert.equal(stage?.status, expected === "block" ? "blocked" : expected === "pass" ? "passed" : "failed");
    if (baseline) {
      run(join(dir, "node_modules/@kontourai/console/console-server/dist/bin/kontour-flow-bridge.js"), [
        "--no-local", "--flow-root", ".kontourai/flow", "--hub", baseline.origin, "--scope", "demo", "--scope-label", "Checkout",
      ]);
      const before = (await readHub(baseline)).pipeline;
      assert.equal(before?.runId, "run-demo");
      const capture = (p: typeof pipeline) => ({
        step: p.currentStageId, status: p.stages.find(item => item.id === gate)?.status,
        returned: p.edges.some(edge => edge.kind === "route-back"),
      });
      console.log("CHECK " + JSON.stringify({ gate, outcome: outcome.status, expected: current.current_step,
        before: capture(before), after: capture(pipeline) }));
    }
    console.log(`${gate} · ${outcome.status} → ${next}\n${delivery.trim()}`);
  }

  function attachReview(step: "implement" | "verify", supersede?: string) {
    const now = new Date().toISOString();
    const observation = new SurveyInputBuilder({ source: "demo-review" }).addObservation({
      id: "sample." + step,
      rawSource: { kind: "web-page", sourceRef: "https://example.test/review/" + step, observedAt: now, locatorScheme: "html" },
      extraction: { target: "decision", value: "accepted", confidence: 1, locator: "html:field=decision",
        excerpt: "Decision: accepted", extractor: "fixture", extractedAt: now },
      reviewOutcome: { status: "verified", actor: "example-reviewer", reviewedAt: now },
      claim: { subjectType: "flow-step", subjectId: "builder." + step, facet: "sample",
        claimType: step === "implement" ? "implementation.scoped-diff" : "quality.tests",
        fieldOrBehavior: "decision", impactLevel: "medium", collectedBy: "sample" },
    }).build();
    const name = step + ".json";
    writeFileSync(join(dir, name), JSON.stringify(validateTrustBundle(buildSurveyTrustBundle(observation))));
    flow("attach-evidence", "demo", "--gate", step + "-gate", "--kind", "trust.bundle", "--file", name,
      ...(supersede ? ["--supersede", supersede] : []));
  }

  console.log("Fictional checkout task, reviews and test results. No software will be published.");
  flow("init", "--demo");
  await checkpoint("implement", "block", "implement");
  attachReview("implement");
  await checkpoint("implement", "pass", "verify");
  writeFileSync(join(dir, "failed.json"), JSON.stringify({ failed: 3 }));
  flow("attach-evidence", "demo", "--gate", "verify-gate", "--kind", "command",
    "--status", "failed", "--file", "failed.json", "--route-reason", "implementation_defect");
  await checkpoint("verify", "route-back", "implement");
  const failed = state().gate_outcomes.find(item => item.gate_id === "verify-gate")?.evidence_refs;
  assert(failed && failed.length === 1, "Expected one failed verification record");
  attachReview("implement");
  await checkpoint("implement", "pass", "verify");
  attachReview("verify", failed[0]);
  await checkpoint("verify", "pass", "publish");
  console.log(flow("resume", "demo").trim());
}

const dir = mkdtempSync(join(tmpdir(), "console-walkthrough-"));
demo(dir).catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => rmSync(dir, { recursive: true, force: true }));

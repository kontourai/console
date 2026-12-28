import assert from "node:assert/strict";
import test from "node:test";
import { parseInitiativeReview, summarizeInitiativeReview } from "../src/initiative-review";

const item = { name: "Example", phase: "monitored", next: "Check the inventory.", href: "https://example.org/check",
  checks: [{ label: "Scope", state: "missing" }] };
const snapshot = { schema: "kontour.initiatives/1", observedAt: 100, refreshBy: 200, projects: [item] };

test("preserve a dated observation, including one that needs refreshing", () => {
  assert.deepEqual(parseInitiativeReview(snapshot, 250), snapshot);
  assert.throws(() => parseInitiativeReview(snapshot, 99));
  for (const extra of [{ raw: true }, { projects: [] }, { projects: [item, item] }, { refreshBy: 100 }])
    assert.throws(() => parseInitiativeReview({ ...snapshot, ...extra }));
});

test("reject ambiguous totals, private fields and unsafe handoffs", () => {
  for (const extra of [{ phase: "rehearsal" }, { checks: [] }, { record: "hidden" },
    { checks: [...item.checks, ...item.checks] }, { checks: [{ label: "Scope", state: "waived" }] },
    ...["javascript:alert(1)", "file:///tmp/demo", "https://a:b@example.org/", "https://example.org/?secret=x",
      "//example.org/", "https://example.org:8888/"].map(href => ({ href }))])
    assert.throws(() => parseInitiativeReview({ ...snapshot, projects: [{ ...item, ...extra }] }));
});

test("overlapping project filters count each check only once and keep input order intact", () => {
  const data = parseInitiativeReview({ ...snapshot, projects: [item,
    { ...item, name: "Practice", phase: "rehearsal", checks: [] },
    { ...item, name: "Current", checks: [{label: "Run", state: "pass"}] },
    { ...item, name: "Mixed", checks: ["fail", "invalid", "stale"].map(state => ({ label: state, state })) },
  ] }, 150);
  const summary = summarizeInitiativeReview(data);
  assert.deepEqual(summary.counts, { pass: 1, fail: 1, invalid: 1, stale: 1, missing: 1 });
  assert.equal(summary.failures, 2);
  assert.equal(summary.evidence, 2);
  assert.deepEqual(summary.projects.map(row => row.project.name), ["Mixed", "Example", "Current", "Practice"]);
  assert.equal(data.projects[0].name, "Example");
});

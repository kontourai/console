import assert from "node:assert/strict";
import test from "node:test";
import { compareRecovery, type Checkpoint } from "../src/sections/ChangeReview";

test("a matching step alone cannot prove recovery", () => {
  const checks: Checkpoint[] = [
    ["implement", "block", "implement", "blocked"],
    ["implement", "pass", "verify", "passed"],
    ["verify", "route-back", "implement", "failed"],
    ["implement", "pass", "verify", "passed"],
    ["verify", "pass", "publish", "passed"],
  ].map(([gate, outcome, expected, status], index) => ({
    gate, outcome, expected,
    before: { step: "implement", status: "blocked", returned: false },
    after: { step: expected, status, returned: index >= 2 },
  }));
  assert.equal(compareRecovery(checks).recovered, true);
  assert.equal(compareRecovery(checks).before, 1);
  assert.equal(compareRecovery(checks.slice(1)).recovered, false);
  checks[2].after.returned = false;
  assert.equal(compareRecovery(checks).recovered, false);
  checks[2].after.returned = true;
  checks[4].after.status = "failed";
  assert.equal(compareRecovery(checks).recovered, false);
});

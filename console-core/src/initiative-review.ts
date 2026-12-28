// A point-in-time producer report. Console has no authority to change a check.
export interface InitiativeReview {
  schema: "kontour.initiatives/1";
  observedAt: number;
  refreshBy: number;
  projects: Array<{
    name: string;
    next: string;
    href: string;
    phase: "monitored" | "rehearsal";
    checks: Array<{ label: string; state: "pass" | "missing" | "stale" | "invalid" | "fail" }>;
  }>;
}

function requireValid(test: unknown): asserts test {
  if (!test) throw new Error("Invalid initiative review");
}

function exact(row: unknown, fields: string) {
  requireValid(row && typeof row === "object" && !Array.isArray(row) &&
    Object.keys(row).sort().join(" ") === fields);
}

function short(text: unknown, max: number): asserts text is string {
  requireValid(typeof text === "string" && text.trim() && text.length <= max &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(text));
}

// Validate both at the input boundary and before rendering any handoff.
export function parseInitiativeReview(input: unknown, now = Date.now()): InitiativeReview {
  exact(input, "observedAt projects refreshBy schema");
  const data = input as InitiativeReview;
  requireValid(data.schema === "kontour.initiatives/1" && Number.isSafeInteger(data.observedAt) &&
    data.observedAt > 0 && data.observedAt <= now && Number.isSafeInteger(data.refreshBy) &&
    data.refreshBy > data.observedAt && data.refreshBy <= 8640000000000000);
  requireValid(Array.isArray(data.projects) && data.projects.length && data.projects.length <= 100);
  const names = new Set<string>();
  for (const item of data.projects) {
    exact(item, "checks href name next phase");
    short(item.name, 80);
    short(item.next, 320);
    short(item.href, 512);
    const link = new URL(item.href);
    requireValid(link.protocol === "https:" && !link.username && !link.password && !link.port &&
      !link.search && link.href === item.href);
    requireValid(!names.has(item.name));
    names.add(item.name);
    requireValid(Array.isArray(item.checks) && item.checks.length <= 100 &&
      item.phase === (item.checks.length ? "monitored" : "rehearsal"));
    const labels = new Set<string>();
    for (const check of item.checks) {
      exact(check, "label state");
      short(check.label, 80);
      requireValid(!labels.has(check.label) && ["pass", "missing", "stale", "invalid", "fail"].includes(check.state));
      labels.add(check.label);
    }
  }
  return data;
}

// Counts are checks, never projects. One project can need both a fix and new evidence.
type State = InitiativeReview["projects"][number]["checks"][number]["state"];
export function summarizeInitiativeReview(review: InitiativeReview) {
  const counts: Record<State, number> = { pass: 0, fail: 0, invalid: 0, stale: 0, missing: 0 };
  const projects = review.projects.map(project => {
    let failures = 0, evidence = 0;
    for (const { state } of project.checks) {
      counts[state]++;
      if (state === "fail" || state === "invalid") failures++;
      if (state === "stale" || state === "missing") evidence++;
    }
    const priority = failures ? 0 : evidence ? 1 : project.phase === "rehearsal" ? 3 : 2;
    return { project, failures, evidence, priority };
  }).sort((a, b) => a.priority - b.priority);
  return { projects, counts, failures: counts.fail + counts.invalid, evidence: counts.stale + counts.missing };
}

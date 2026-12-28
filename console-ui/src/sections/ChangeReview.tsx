import React from "react";

type Observation = { step: string; status?: string; returned: boolean };
export interface Checkpoint {
  gate: string; outcome: string; expected: string;
  before: Observation; after: Observation;
}
interface Props {
  problem: string; request: string; baseline: string; base: string; head: string;
  files: { path: string; added: string; removed: string }[];
  checks: Checkpoint[]; limitation: string; example: string;
}

const stageFor: Record<string, string> = { pass: "passed", block: "blocked", "route-back": "failed" };
const labels: Record<string, string> = {
  implement: "Implementation", verify: "Verification", publish: "Publish",
};
const readable = (value: string) => labels[value] ?? value;

export function compareRecovery(checks: Checkpoint[]) {
  const last = checks.at(-1);
  const back = checks.findIndex(check => check.outcome === "route-back");
  const matches = (check: Checkpoint, i: number, side: "before" | "after") => {
    const observed = check[side];
    return Boolean(stageFor[check.outcome]) && observed.step === check.expected &&
      observed.status === stageFor[check.outcome] && observed.returned === (back >= 0 && i >= back);
  };
  const correct = checks.filter((c, i) => matches(c, i, "after")).length;
  const recovered = last && checks.length === 5 && correct === checks.length && back >= 0 && back < checks.length - 1 &&
    last.outcome === "pass" && last.gate === checks[back].gate;
  const before = checks.filter((c, i) => matches(c, i, "before")).length;
  return { correct, before, matches, recovered: !!recovered, back, last };
}

export function ChangeReview({ problem, request, baseline, base, head, files, checks, limitation, example }: Props) {
  const { correct, before, matches, recovered, back, last } = compareRecovery(checks);
  return <main className="change-review">
    <header><strong>Kontour Console</strong><span>Change review · Local replay</span></header>
    <h1>{problem}</h1>
    <p className="brief">{request}</p>
    <section className="verdict" data-recovered={!!recovered}>
      <div><small>{recovered ? "Retry confirmed" : "Needs investigation"}</small>
        <h2>{recovered ? "No. The retry cleared the block." : "Recovery is unconfirmed."}</h2>
        {last && <p>Flow reached <b>{readable(last.expected)}</b>. {baseline} showed <b>{readable(last.before.step)}</b>.
          {" "}The local build showed <b>{readable(last.after.step)}</b>.</p>}
      </div>
      <div className="tally"><strong>{correct} / {checks.length}</strong><span>matched Flow</span></div>
    </section>
    <section className="comparison">
      <h2>Where did the two versions disagree?</h2>
      <div className="comparison-grid keys"><span>Test action</span><span>{baseline} · {before}/{checks.length}</span><span>Local fix · {correct}/{checks.length}</span></div>
      {checks.map((check, i) => <details key={i}>
        <summary className="comparison-grid">
          <span><i>{i + 1}</i>{check.outcome === "block" ? "Started without evidence" :
            check.outcome === "route-back" ? "Reported a failing test" :
            check.gate === "verify" ? "Replaced the failed result" :
            i > back && back >= 0 ? "Submitted the correction" : "Submitted the changes"}</span>
          {(["before","after"] as const).map(side => <span key={side} data-match={matches(check, i, side)}>
            {matches(check, i, side) ? "✓ " : "× "}{readable(check[side].step)}
            {i === back && <small>{check[side].returned ? "Return recorded" : "Return missing"}</small>}
          </span>)}
        </summary>
        <div className="trace">
          <p>Flow recorded <b>{check.gate} · {check.outcome}</b>. Expected next step <b>{check.expected}</b>.</p>
          {(["before","after"] as const).map(side => <p key={side}>{side === "before" ? baseline : "Local fix"} · {check.gate} was {check[side].status ?? "unreported"} · {check[side].returned ? "return recorded" : "no return recorded"}</p>)}
        </div>
      </details>)}
      <p className="hint">Open a row to inspect the step, result and retry history.</p>
    </section>
    <details className="changed">
      <summary>{files.length} files changed · {base.slice(0,7)} → {head.slice(0,7)}</summary>
      <p>Committed changes between these Git revisions. The earlier replay used the published bridge.</p>
      {files.map(f => <div key={f.path}><code>{f.path}</code><span>+{f.added} −{f.removed}</span></div>)}
    </details>
    <footer><strong>What’s still untested?</strong><p>{limitation}</p><small>{example}</small></footer>
  </main>;
}

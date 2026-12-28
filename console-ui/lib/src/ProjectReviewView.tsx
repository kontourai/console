import React from "react";
import type { InitiativeReview } from "@kontourai/console-core";

export interface ProjectReviewViewProps {
  project: Omit<InitiativeReview["projects"][number], "href">;
  observedAt: number;
  refreshBy: number;
  now: number;
  /** A host can provide an authorized read-only destination. Never follow a record automatically. */
  handoff?: React.ReactNode;
}

const descriptions = { missing: "Needs evidence", stale: "Out of date", invalid: "Invalid evidence", fail: "Failed" };

/** A single producer's summary, without a hub, network request, or action authority. */
export function ProjectReviewView({ project, observedAt, refreshBy, now, handoff }: ProjectReviewViewProps) {
  const { name, phase, checks, next } = project;
  const open = checks.filter(check => check.state !== "pass");
  const stale = !(observedAt <= now && now < refreshBy);
  return (
    <article className="k-project-review" aria-label={name}>
      <header>
        <h2>{name}</h2>
        <time dateTime={new Date(observedAt).toISOString()}>{new Date(observedAt).toLocaleString()}</time>
      </header>
      {stale && <strong className="k-review-stale">Historical snapshot · refresh due</strong>}
      {phase === "rehearsal" ? <p>Rehearsal · excluded from monitored checks</p> :
        open.length ? <div className="k-review-findings">{open.map(({ label, state }) =>
          <div key={label} data-state={state}>
            <strong>{label}</strong><span>{state === "pass" ? "" : descriptions[state]}</span>
          </div>)}</div> : <p>All checks passed at review.</p>}
      <div className="k-review-instruction">
        <h3>Next step</h3>
        <p>{next}</p>
        {handoff}
      </div>
      {checks.length > 0 && <details>
        <summary>{checks.length - open.length} of {checks.length} passed at review</summary>
        <ul>{[...open, ...checks.filter(c => c.state === "pass")].map(check =>
          <li key={check.label}><span>{check.label}</span><span data-state={check.state}>{check.state}</span></li>
        )}</ul>
      </details>}
    </article>
  );
}

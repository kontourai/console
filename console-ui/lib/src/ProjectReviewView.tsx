import React from "react";
import { StatusBadge } from "@kontourai/ui/react";
import type { InitiativeReview } from "@kontourai/console-core";

export interface ProjectReviewViewProps {
  project: Omit<InitiativeReview["projects"][number], "href">;
  observedAt: number;
  refreshBy: number;
  now: number;
  /** A host can provide an authorized read-only destination. Never follow a record automatically. */
  handoff?: React.ReactNode;
}

/** A single producer's summary, without a hub, network request, or action authority. */
export function ProjectReviewView({ project, observedAt, refreshBy, now, handoff }: ProjectReviewViewProps) {
  const { name, phase, checks, next } = project;
  const open = checks.filter(check => check.state !== "pass");
  const stale = !(observedAt <= now && now < refreshBy);
  return (
    <article className="k-project-review" aria-label={name}>
      <header>
        <h2>{name}</h2>
        {phase === "rehearsal" ? <StatusBadge status="Rehearsal" tone="neutral" /> :
          <StatusBadge status={stale ? "Refresh due" : open.length ? open.length + " open" : "Verified"}
            tone={stale || open.length ? "caution" : "positive"} />}
      </header>
      <p>{next}</p>
      <small>Snapshot · <time dateTime={new Date(observedAt).toISOString()}>{new Date(observedAt).toLocaleString()}</time></small>
      {checks.length > 0 && <details>
        <summary>{checks.length - open.length} of {checks.length} passed at review</summary>
        <ul>{[...open, ...checks.filter(c => c.state === "pass")].map(check =>
          <li key={check.label}><span>{check.label}</span><span data-state={check.state}>{check.state}</span></li>
        )}</ul>
      </details>}
      {handoff}
    </article>
  );
}

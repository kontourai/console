import { useEffect, useState } from "react";
import { ConsoleIcon } from "@kontourai/ui/react";
import { ProjectReviewView } from "@kontourai/console-ui";
import { parseInitiativeReview, summarizeInitiativeReview, type InitiativeReview } from "@kontourai/console-core";
import { useTheme } from "../hooks/useTheme";

// This view never initializes a hub connection or reads stored hub credentials.
export default function LocalReview() {
  const { theme, toggleTheme } = useTheme();
  const [review, setReview] = useState<InitiativeReview | null>(null);
  const [demo, setDemo] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const request = new AbortController();
    fetch("/review.json", { cache: "no-store", credentials: "omit", redirect: "error", signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error("Review unavailable");
        if (!request.signal.aborted) setDemo(response.headers.get("X-Console-Example") === "fictional");
        return response.json();
      }).then(data => {
        if (request.signal.aborted) return;
        setReview(parseInitiativeReview(data));
        setNow(Date.now());
      }).catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, []);
  useEffect(() => {
    if (!review || now >= review.refreshBy) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(review.refreshBy - now, 60_000));
    return () => clearTimeout(timer);
  }, [review, now]);
  if (!review) return <main className="shell" role="status">{failed ? "Review unavailable. Start Console with a valid snapshot." : "Opening review…"}</main>;
  const { observedAt, refreshBy } = review;
  const { projects, counts, failures, evidence } = summarizeInitiativeReview(review);
  const passed = counts.pass;
  const open = failures + evidence;
  const total = passed + open;
  const visible = projects.filter(row => {
    switch (filter) {
      case "Rehearsals": return row.project.phase === "rehearsal";
      case "Failed or invalid": return row.failures > 0;
      case "Missing or stale": return row.evidence > 0;
      case "Open checks": return row.failures + row.evidence > 0;
      default: return true;
    }
  });
  const focus = (visible.find(row => row.project.name === selected) ?? visible[0])?.project;
  const stale = now >= refreshBy;
  const first = projects[0];
  const next = first.failures ? "Check a failed or invalid result first" :
    first.evidence ? "Ask for current evidence" : null;
  return <main className="shell local-review">
    <header className="review-mast">
      <ConsoleIcon size={26} title="Kontour Console" />
      <strong>Kontour Console</strong><span>Local snapshot</span>
      <button type="button" className="ov-link" onClick={toggleTheme}>{theme === "dark" ? "Light" : "Dark"} theme</button>
    </header>
    {demo && <p className="review-example">Fictional checkout example · No live checks or outside links</p>}
    <section className="review-brief" aria-label="Portfolio at review">
      <div>
        <p className="console-kicker">{demo ? "Which release needs attention first?" : "Portfolio review"}</p>
        <h1>{!total ? "Rehearsals only" : !open ? "All checks passed at review" :
          open + (open === 1 ? " open check" : " open checks")}</h1>
        <p role="status">{stale ? "Refresh due. Review again before acting." :
          "Refresh by " + new Date(refreshBy).toLocaleString()}</p>
      </div>
      {total > 0 && <div className="review-tally">
        <strong>{passed} of {total} checks passed at review</strong>
        <div className="review-bars" aria-hidden="true">
          {total <= 48 ? Array.from({length: total}, (_, i) => <i key={i} data-state={i < passed ? "pass" : i < passed + failures ? "failure" : "evidence"} />) :
            <progress value={passed} max={total} />}
        </div>
        <p>{failures} failed or invalid · {evidence} missing or stale</p>
        <p>Rehearsals excluded · {new Date(observedAt).toLocaleString()}</p>
      </div>}
    </section>
    {!stale && next && <div className="review-priority">
      <strong>{next}</strong>
      <button type="button" onClick={() => { setFilter("All"); setSelected(first.project.name); }}>{first.project.name} →</button>
    </div>}
    <div className="review-browser">
      <section aria-label="Project selection">
        <div role="group" aria-label="Filter projects">
          {["All", "Open checks", "Failed or invalid", "Missing or stale", "Rehearsals"].map(label =>
            <button key={label} type="button" aria-pressed={filter === label}
              onClick={() => { setFilter(label); setSelected(""); }}>{label}</button>)}
        </div>
        <div className="review-index">
          {visible.map(({project: p, failures, evidence, priority}) => {
            const count = failures + evidence;
            return <button type="button" key={p.name} aria-current={p === focus ? "true" : undefined}
              aria-controls="project-focus" onClick={() => setSelected(p.name)}>
              <strong>{p.name}</strong>
              <span data-priority={priority}>{p.phase === "rehearsal" ? "Rehearsal" :
                count ? count + " open" : "Passed"}</span>
            </button>;
          })}
        </div>
      </section>
      <section id="project-focus" aria-live="polite">
        {focus ? <ProjectReviewView key={focus.name} project={focus} observedAt={observedAt} refreshBy={refreshBy} now={now}
          handoff={demo ? <small>{focus === first.project ? "Next, choose Delivery tracker to see where evidence is missing." :
            "Compare the reported checks below. Each project supplies its own next step."}</small> : <a href={focus.href} target="_blank" rel="noreferrer noopener">Open {new URL(focus.href).hostname} ↗</a>} />
          : <p>No projects match this filter.</p>}
      </section>
    </div>
  </main>;
}

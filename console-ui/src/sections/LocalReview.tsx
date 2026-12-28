import { useEffect, useState } from "react";
import { ConsoleIcon } from "@kontourai/ui/react";
import { ProjectReviewView } from "@kontourai/console-ui";
import { parseInitiativeReview, type InitiativeReview } from "@kontourai/console-core";
import { useTheme } from "../hooks/useTheme";

// This view never initializes a hub connection or reads stored hub credentials.
export default function LocalReview() {
  const { theme, toggleTheme } = useTheme();
  const [review, setReview] = useState<InitiativeReview | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const request = new AbortController();
    fetch("/review.json", { cache: "no-store", credentials: "omit", redirect: "error", signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error("Review unavailable");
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
  const { projects, observedAt, refreshBy } = review;
  const checks = projects.flatMap(p => p.checks);
  const passed = checks.filter(c => c.state === "pass").length;
  const visible = projects.filter(p => filter === "All" || (filter === "Rehearsals"
    ? p.phase === "rehearsal" : p.checks.some(c => c.state !== "pass")));
  const open = checks.length - passed;
  const priority = (p: InitiativeReview["projects"][number]) => p.phase === "rehearsal" ? 3 :
    p.checks.some(c => c.state === "fail" || c.state === "invalid") ? 0 :
    p.checks.some(c => c.state !== "pass") ? 1 : 2;
  visible.sort((a,b) => priority(a) - priority(b));
  const focus = visible.find(p => p.name === selected) ?? visible[0];
  const stale = now >= refreshBy;
  return <main className="shell local-review">
    <header className="review-mast">
      <ConsoleIcon size={26} title="Kontour Console" />
      <strong>Kontour Console</strong><span>Local snapshot</span>
      <button type="button" className="ov-link" onClick={toggleTheme}>{theme === "dark" ? "Light" : "Dark"} theme</button>
    </header>
    <section className="review-brief" aria-label="Portfolio at review">
      <div>
        <p className="console-kicker">Portfolio review</p>
        <h1>{!checks.length ? "Rehearsals only" : !open ? "All checks passed at review" :
          open + (open === 1 ? " open check" : " open checks")}</h1>
        <p role="status">{stale ? "Refresh due. Review again before acting." :
          "Refresh by " + new Date(refreshBy).toLocaleString()}</p>
      </div>
      {checks.length > 0 && <div className="review-tally">
        <strong>{passed} of {checks.length} checks passed at review</strong>
        <div className="review-bars" aria-hidden="true">
          {checks.length <= 48 ? Array.from({length: checks.length}, (_, i) => <i key={i} data-open={i >= passed} />) :
            <progress value={passed} max={checks.length} />}
        </div>
        <p>Rehearsals excluded</p>
      </div>}
    </section>
    <div className="review-browser">
      <section aria-label="Project selection">
        <div role="group" aria-label="Filter projects">
          {["All", "Open checks", "Rehearsals"].map(label =>
            <button key={label} type="button" aria-pressed={filter === label}
              onClick={() => { setFilter(label); setSelected(""); }}>{label}</button>)}
        </div>
        <div className="review-index">
          {visible.map(p => {
            const count = p.checks.filter(c => c.state !== "pass").length;
            return <button type="button" key={p.name} aria-current={p === focus ? "true" : undefined}
              aria-controls="project-focus" onClick={() => setSelected(p.name)}>
              <strong>{p.name}</strong>
              <span data-priority={priority(p)}>{p.phase === "rehearsal" ? "Rehearsal" :
                count ? count + " open" : "Passed"}</span>
            </button>;
          })}
        </div>
      </section>
      <section id="project-focus" aria-live="polite">
        {focus ? <ProjectReviewView key={focus.name} project={focus} observedAt={observedAt} refreshBy={refreshBy} now={now}
          handoff={<a href={focus.href} target="_blank" rel="noreferrer noopener">Open {new URL(focus.href).hostname} ↗</a>} />
          : <p>No projects match this filter.</p>}
      </section>
    </div>
  </main>;
}

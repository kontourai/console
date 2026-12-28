import { useEffect, useState } from "react";
import { Topbar } from "@kontourai/ui/react";
import { ProjectReviewView } from "@kontourai/console-ui";
import { parseInitiativeReview, type InitiativeReview } from "@kontourai/console-core";
import { useTheme } from "../hooks/useTheme";

// This view never initializes a hub connection or reads stored hub credentials.
export default function LocalReview() {
  const { theme, toggleTheme } = useTheme();
  const [review, setReview] = useState<InitiativeReview | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("All");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const request = new AbortController();
    fetch("/review.json", { cache: "no-store", credentials: "omit", redirect: "error", signal: request.signal })
      .then(response => response.json()).then(data => {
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
  return <main className="shell local-review">
    <Topbar eyebrow="Kontour Console · Local review" title="Projects and initiatives"
      actions={<button type="button" className="ov-link" onClick={toggleTheme}>{theme === "dark" ? "Light" : "Dark"} theme</button>} />
    <section className="ov-section">
      <h1 className="ov-title">{checks.length ? passed + " of " + checks.length + " checks passed at review" : "No monitored checks"}</h1>
      <p role="status">{now >= refreshBy ? "Refresh due. Run a new review before relying on these results." :
        "Snapshot only. Refresh by " + new Date(refreshBy).toLocaleString() + "."} Rehearsals are excluded.</p>
      <div role="group" aria-label="Filter projects">
        {["All", "Open checks", "Rehearsals"].map(label =>
          <button key={label} type="button" aria-pressed={filter === label} onClick={() => setFilter(label)}>{label}</button>)}
      </div>
      <div className="review-projects">
        {visible.map(({ href, ...project }) =>
          <ProjectReviewView key={project.name} project={project} observedAt={observedAt} refreshBy={refreshBy} now={now}
            handoff={<a href={href} target="_blank" rel="noreferrer noopener">Open {new URL(href).hostname} ↗</a>} />)}
        {!visible.length && <p>No projects match this filter.</p>}
      </div>
    </section>
  </main>;
}

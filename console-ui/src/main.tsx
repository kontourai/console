import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@kontourai/console-ui/project-review.css";
import "@kontourai/ui/tokens.css";
import "@kontourai/ui/themes.css";
import "@kontourai/ui/react/styles.css";
import "@xyflow/react/dist/base.css";
// #230: import the ACTUAL published `@kontourai/console-ui` package + its
// `./board.css` export (not a relative reach into lib/src) — the app is a
// real consumer of its own published surface, exercised by this repo's own
// browser suite, not a special-cased fork.
import "@kontourai/console-ui/board.css";
import "./styles.css";
import "./workspace.css";

// A private snapshot needs neither the graph renderer nor the live hub client.
const Root = location.hostname === "127.0.0.1" && location.pathname === "/review"
  ? lazy(() => import("./sections/LocalReview"))
  : lazy(() => import("./App"));

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <Suspense fallback={<main className="shell">Opening Console…</main>}><Root /></Suspense>
  </StrictMode>
);

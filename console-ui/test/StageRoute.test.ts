import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { reviewFocus, ReviewFocus } from "../src/sections/ReviewFocus";
import { OverviewSection } from "../src/sections/OverviewSection";
import { buildPipeline, type OperatingState } from "@kontourai/console-core";
import { StageRoute } from "../src/components/StageRoute";

test("the stage route shows current status and draws only declared forward links", () => {
  const pipeline = buildPipeline({ steps: [
    { id: "review", next: "check" }, { id: "check", next: null }, { id: "archive", next: null },
  ] }, { run_id: "sample", current_step: "check", status: "blocked" });
  const html = renderToStaticMarkup(createElement(StageRoute, { pipeline, selected: "check", onSelect() {} }));
  assert.equal(html.match(/<path /g)?.length, 1);
  assert.equal(html.match(/<button /g)?.length, 3);
  assert.match(html, /aria-current="step" aria-label="Stage check, status: blocked" aria-pressed="true"/);
  assert.match(html, /data-complete="true"/);
});


test("review focus requires a single matching blocked run and an open requirement", () => {
  const pipeline = buildPipeline({
    steps: [{ id: "edit", next: null }],
    gates: { check: { step: "edit", expects: [
      { id: "files", kind: "implementation.scoped-diff", description: "Scoped change", required: true },
    ] } },
  }, { run_id: "sample", current_step: "edit", status: "blocked" });
  const process = { id: pipeline.runId, currentStep: "edit", status: "blocked" };
  const state = { processes: [process], pipeline } as OperatingState;
  const focus = reviewFocus(state);
  assert.ok(focus);
  const html = renderToStaticMarkup(createElement(ReviewFocus, { ...focus, onOpen() {} }));
  assert.match(html, /Which files changed/);
  assert.match(html, /Copy request/);
  for (const processes of [[process, process], [{ ...process, id: "other" }],
    [{ ...process, currentStep: "next" }], [{ ...process, status: "running" }]]) {
    assert.equal(reviewFocus({ ...state, processes } as OperatingState), null);
  }
  const home = (liveStatus: string) => renderToStaticMarkup(createElement(OverviewSection,
    { state, liveStatus, telemetry: null, onOpen() {} }));
  assert.match(home("live"), /Show full dashboard/);
  assert.doesNotMatch(home("stream disconnected"), /Copy request/);
  pipeline.stages[0].gates[0].status = "passed";
  assert.equal(reviewFocus(state), null);
});

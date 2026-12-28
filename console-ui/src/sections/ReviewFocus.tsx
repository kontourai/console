import React, { useState } from "react";
import type { OperatingState, Pipeline, PipelineStage } from "@kontourai/console-core";
import { matchingPipeline } from "./board/deriveRunDetail";
import { StageRoute } from "../components/StageRoute";

// Narrow the home view only if the process, stage and declared requirements
// agree. A stale snapshot must not supply advice about a different run.
export function reviewFocus(state: OperatingState) {
  if (state.processes?.length !== 1) return null;
  const process = state.processes[0];
  if (process.status !== "blocked") return null;
  const pipeline = matchingPipeline(state, process.id);
  const id = typeof process.currentStep === "string" ? process.currentStep : process.currentStep?.id;
  if (!pipeline || !id || pipeline.isDag || pipeline.runStatus !== "blocked" || pipeline.currentStageId !== id ||
      !Array.isArray(pipeline.edges) || !pipeline.edges.every(edge => edge && typeof edge.from === "string" && typeof edge.to === "string") ||
      (pipeline.runLabel != null && typeof pipeline.runLabel !== "string") || !pipeline.stages.every(s => Array.isArray(s.gates) &&
        s.gates.every(g => g && typeof g.label === "string" && typeof g.status === "string" && Array.isArray(g.expects) && g.expects.every(e => e && typeof e.label === "string")))) return null;
  const stage = pipeline.stages.find(s => s.id === id);
  if (stage?.status !== "blocked" || !required(stage).length) return null;
  return { stage, pipeline };
}

function required(stage: PipelineStage) {
  return stage.gates.filter(g => g.status !== "passed").flatMap(g => g.expects.filter(e => e.required));
}

function promptFor(stage: PipelineStage) {
  const checks = required(stage);
  if (checks.length === 1) {
    if (checks[0].kind === "implementation.scoped-diff") return {
      question: "Which files changed?",
      request: "Please share the list of changed files and explain how each change fits the plan. Flag anything outside it.",
    };
    if (checks[0].kind === "quality.tests") return {
      question: "Did the tests pass?",
      request: "Please share the latest test results, including anything that failed or was skipped.",
    };
  }
  return {
    question: "What needs checking?",
    request: "Please share evidence for the following requirements.\n" + checks.map(e => "• " + e.label).join("\n"),
  };
}

export function ReviewFocus({ stage, pipeline, onOpen }: {
  stage: PipelineStage; pipeline: Pipeline; onOpen: () => void;
}) {
  const [selected, select] = useState(stage.id);
  const [result, setResult] = useState<{ text: string; message: string }>();
  const inspecting = pipeline.stages.find(s => s.id === selected) ?? stage;
  const { question, request } = promptFor(stage);
  const draft = [pipeline.runLabel || pipeline.runId, request].join("\n\n");
  return <section className="review-focus" aria-label="Blocked work">
    <header>
      <p className="focus-label"><span>Blocked</span> {pipeline.runLabel || pipeline.runId}</p>
      <h2>{question}</h2>
    </header>
    <div className="focus-layout">
      <div className="focus-evidence">
        <StageRoute pipeline={pipeline} selected={inspecting.id} onSelect={select} />
        <div className="focus-check" aria-live="polite">
          <p className="console-kicker">{inspecting.label} · {inspecting.status} · Requirement</p>
          {inspecting.gates.length ? inspecting.gates.map(g =>
            <div key={g.id}>
              {g.expects.length ? g.expects.map(e => <p key={e.id}>{!e.required && "Optional · "}{e.label}</p>) : <p>{g.label} · {g.status}</p>}
            </div>) : <p>{inspecting.configWarning || "No check is defined for this step."}</p>}
        </div>
      </div>
      <aside className="focus-request">
        <h3>Ask for evidence</h3>
        {required(stage).some(check => check.kind === "implementation.scoped-diff") &&
          <small className="focus-limit">This view has the plan’s check, but no file comparison.</small>}
        <p>{request}</p>
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(draft); setResult({ text: draft, message: "Copied with the run name. Nothing sent." }); }
          catch { setResult({ text: draft, message: "Select the text above to copy it." }); }
        }}>Copy request</button>
        <small role="status">{result?.text === draft ? result.message : "Includes the run name. Nothing is sent."}</small>
        <button type="button" className="inspect-run" onClick={onOpen}>Inspect the run →</button>
      </aside>
    </div>
  </section>;
}

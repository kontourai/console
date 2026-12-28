import type { Pipeline, PipelineStage } from "@kontourai/console-core";
import React, { type CSSProperties } from "react";

// The landscape is illustrative. Only draw a segment for a declared link.
// Vertical position has no quantitative meaning.
function altitude(i: number, count: number) {
  return 68 - 34 * i / Math.max(1, count - 1) - (i % 2) * 12;
}

export function StageRoute({ pipeline, selected, onSelect }: {
  pipeline: Pipeline;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const { stages, edges } = pipeline;
  const glyph: Record<PipelineStage["status"], string> = {
    passed: "✓", failed: "×", blocked: "!", current: "→", pending: "", ready: "◎",
  };
  return (
    <div className="stage-route-scroll">
      <div className="stage-route" style={{ "--steps": stages.length } as CSSProperties}>
        <svg viewBox={`0 0 ${100 * stages.length} 100`} preserveAspectRatio="none" aria-hidden="true">
          {stages.map((stage, i) => {
            const next = stages[i + 1];
            if (!next || !edges.some(e => e.kind === "next" && e.from === stage.id && e.to === next.id)) return null;
            const x = i * 100 + 50;
            const y = altitude(i, stages.length);
            const end = altitude(i + 1, stages.length);
            return <path key={stage.id} data-complete={stage.status === "passed"} pathLength="100"
              vectorEffect="non-scaling-stroke" d={`M${x} ${y} C${x+50} ${y} ${x+50} ${end} ${x+100} ${end}`} />;
          })}
        </svg>
        {stages.map((stage, i) =>
          <button type="button" key={stage.id} data-status={stage.status}
            aria-current={pipeline.currentStageId === stage.id ? "step" : undefined}
            aria-label={`Stage ${stage.label}, status: ${stage.status}${stage.configWarning ? " (config warning)" : ""}`}
            aria-pressed={selected === stage.id} onClick={() => onSelect(stage.id)}>
            <span className="route-position">
              <span className="route-mark" style={{ top: altitude(i, stages.length) + "%" }}>
                {glyph[stage.status] || i + 1}
              </span>
            </span>
            <strong>{stage.label}{stage.configWarning && <span title={stage.configWarning}> ⚠</span>}</strong>
            <span className="route-status">{stage.status}</span>
          </button>
        )}
      </div>
    </div>
  );
}

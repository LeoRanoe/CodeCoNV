import type { CSSProperties } from "react";

/** The colour says a state (late, waiting, done); a part without one is the rest. Name and figure always stand beside it. */
export type BarPart = { label: string; count: number; tone?: "red" | "amber" | "green" };

/** One whole, split into parts that do not overlap. */
export function SplitBar({ parts }: { parts: BarPart[] }) {
  return (
    <span className="split-bar">
      <span className="split-bar__track" aria-hidden="true">{parts.filter((part) => part.count).map((part) => <i data-tone={part.tone} style={{ flexGrow: part.count }} key={part.label} />)}</span>
      <span className="split-bar__legend">{parts.map((part) => <span key={part.label}><i data-tone={part.tone} aria-hidden="true" /><b>{part.count}</b> {part.label}</span>)}</span>
    </span>
  );
}

/** Counts side by side, which may overlap: the longest bar is the highest count. */
export function CountBars({ parts }: { parts: BarPart[] }) {
  const highest = Math.max(1, ...parts.map((part) => part.count));
  return (
    <span className="count-bars">
      {parts.map((part) => (
        <span key={part.label}>
          <span><b>{part.count}</b> {part.label}</span>
          <span className="count-bars__track" aria-hidden="true"><i data-tone={part.tone} style={{ "--share": part.count / highest } as CSSProperties} /></span>
        </span>
      ))}
    </span>
  );
}

/** How far something is, as a ring with the percentage in it. */
export function ProgressRing({ percent }: { /** null while it is not known. */ percent: number | null }) {
  return (
    <span className="progress-ring">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="17" />
        {percent ? <circle className="progress-ring__done" cx="20" cy="20" r="17" pathLength={100} strokeDasharray={`${percent} 100`} transform="rotate(-90 20 20)" /> : null}
      </svg>
      <strong>{percent === null ? "–" : `${percent}%`}</strong>
    </span>
  );
}

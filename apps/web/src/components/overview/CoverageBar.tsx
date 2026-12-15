import { CoverageStatusSchema, type Coverage, type CoverageStatus } from "@policy-copilot/core";

export const STATUS: Record<CoverageStatus, { label: string; pill: string; bar: string }> = {
  covered: { label: "Covered", pill: "bg-accent-soft text-accent-strong", bar: "bg-accent" },
  partial: { label: "Partial", pill: "bg-warn-soft text-warn", bar: "bg-warn" },
  gap: { label: "Gap", pill: "bg-danger-soft text-danger", bar: "bg-danger" },
  unaddressed: { label: "Not addressed", pill: "bg-canvas text-muted", bar: "bg-line" },
};

/** One stacked bar of every control's status. `animated` draws it in on first render. */
export const CoverageBar = ({
  totals,
  animated = true,
}: {
  totals: Coverage["totals"];
  animated?: boolean;
}) => {
  const all = CoverageStatusSchema.options.reduce((sum, s) => sum + totals[s], 0);
  return (
    <div
      className="flex h-2.5 overflow-hidden rounded-full bg-canvas"
      role="img"
      aria-label={CoverageStatusSchema.options
        .map((s) => `${totals[s]} ${STATUS[s].label.toLowerCase()}`)
        .join(", ")}
    >
      {/* The track stays put; the coloured part is revealed left to right on first render. */}
      <div className={`flex h-full w-full ${animated ? "origin-left animate-bar-reveal" : ""}`}>
        {CoverageStatusSchema.options.map((s) => (
          <div key={s} className={STATUS[s].bar} style={{ width: `${(totals[s] / all) * 100}%` }} />
        ))}
      </div>
    </div>
  );
};

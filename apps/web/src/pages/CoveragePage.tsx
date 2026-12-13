import { CoverageStatusSchema, type Coverage, type CoverageStatus } from "@policy-copilot/core";
import { Link, useSearchParams } from "react-router";
import { coverageByTheme, type CoverageRow } from "../analysis.ts";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { useAnalyseDocument, useCoverage, useFramework } from "../queries.ts";

const STATUS: Record<CoverageStatus, { label: string; pill: string; bar: string }> = {
  covered: { label: "Covered", pill: "bg-accent-soft text-accent-strong", bar: "bg-accent" },
  partial: { label: "Partial", pill: "bg-warn-soft text-warn", bar: "bg-warn" },
  gap: { label: "Gap", pill: "bg-danger-soft text-danger", bar: "bg-danger" },
  unaddressed: { label: "Not addressed", pill: "bg-canvas text-muted", bar: "bg-line" },
};

const SummaryBar = ({ totals }: { totals: Coverage["totals"] }) => {
  const all = CoverageStatusSchema.options.reduce((sum, s) => sum + totals[s], 0);
  return (
    <div
      className="flex h-2.5 overflow-hidden rounded-full bg-canvas"
      role="img"
      aria-label={CoverageStatusSchema.options
        .map((s) => `${totals[s]} ${STATUS[s].label.toLowerCase()}`)
        .join(", ")}
    >
      {CoverageStatusSchema.options.map((s) => (
        <div key={s} className={STATUS[s].bar} style={{ width: `${(totals[s] / all) * 100}%` }} />
      ))}
    </div>
  );
};

const PolicyLink = ({ id, title, note }: { id: string; title: string; note?: string }) => (
  <Link
    to={`/documents/${id}`}
    className="rounded border border-line px-1.5 py-0.5 text-xs text-ink hover:border-accent hover:text-accent"
  >
    {title}
    {note && <span className="text-muted"> · {note}</span>}
  </Link>
);

const Row = ({ row, titles }: { row: CoverageRow; titles: ReadonlyMap<string, string> }) => (
  <li className="grid gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[1fr_auto]">
    <p className="text-sm leading-snug">
      <span className="mr-1.5 font-mono text-xs text-muted">{row.control.id}</span>
      <span className="font-medium">{row.control.title}</span>
    </p>
    <span
      className={`justify-self-start rounded px-1.5 py-0.5 text-[11px] font-medium sm:justify-self-end ${STATUS[row.status].pill}`}
    >
      {STATUS[row.status].label}
    </span>
    {(row.coveredBy.length > 0 || row.gapIn.length > 0) && (
      <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
        {row.coveredBy.map((c) => (
          <PolicyLink
            key={c.documentId}
            id={c.documentId}
            title={titles.get(c.documentId) ?? "Untitled"}
            note={c.coverage === "partial" ? "partial" : undefined}
          />
        ))}
        {row.gapIn.length > 0 && <span className="text-xs text-muted">Missing from:</span>}
        {row.gapIn.map((id) => (
          <PolicyLink key={id} id={id} title={titles.get(id) ?? "Untitled"} />
        ))}
      </div>
    )}
  </li>
);

const NeedsAnalysis = ({ policy }: { policy: Coverage["policies"][number] }) => {
  const analyse = useAnalyseDocument(policy.id);
  return (
    <li className="space-y-1">
      <div className="flex flex-wrap items-center gap-3">
        <PolicyLink
          id={policy.id}
          title={policy.title}
          note={policy.analysis === "none" ? "not analysed" : "changed since"}
        />
        <button
          type="button"
          onClick={() => analyse.mutate()}
          disabled={analyse.isPending}
          className="text-xs font-medium text-accent hover:text-accent-strong disabled:opacity-40"
        >
          {analyse.isPending ? "Analysing…" : "Analyse"}
        </button>
      </div>
      {analyse.isError && <ErrorNotice error={analyse.error} />}
    </li>
  );
};

/** Annex A coverage across every policy, from each one's latest stored analysis. */
export const CoveragePage = () => {
  const coverage = useCoverage();
  const framework = useFramework();
  const [params, setParams] = useSearchParams();
  const parsed = CoverageStatusSchema.safeParse(params.get("status"));
  const status = parsed.success ? parsed.data : null;

  const error = coverage.error ?? framework.error;
  const data = coverage.data;
  const titles = new Map(data?.policies.map((p) => [p.id, p.title]));
  const needsAnalysis = data?.policies.filter((p) => p.analysis !== "current") ?? [];
  const groups = data && framework.data ? coverageByTheme(data, framework.data, status) : [];

  const filter = (next: CoverageStatus | null) =>
    setParams(next ? { status: next } : {}, { replace: true });

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-5 py-10">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Coverage</h1>
        <p className="text-sm text-muted">
          ISO/IEC 27001:2022 Annex A across all your policies, from each policy's latest analysis.
        </p>
      </div>

      {error && <ErrorNotice error={error} />}
      {(coverage.isPending || framework.isPending) && !error && (
        <p className="text-sm text-muted">Loading…</p>
      )}

      {data && (
        <>
          {data.policies.length === 0 && (
            <p className="text-sm text-muted">
              No policies yet.{" "}
              <Link to="/" className="text-accent hover:underline">
                Upload one
              </Link>{" "}
              and analyse it to see coverage here.
            </p>
          )}

          {needsAnalysis.length > 0 && (
            <div className="space-y-2 rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
              <p className="text-ink">
                Until these are analysed, coverage leaves them out or uses an older result:
              </p>
              <ul className="space-y-1.5">
                {needsAnalysis.map((p) => (
                  <NeedsAnalysis key={p.id} policy={p} />
                ))}
              </ul>
            </div>
          )}

          <section className="space-y-3" aria-label="Summary">
            <SummaryBar totals={data.totals} />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => filter(null)}
                aria-pressed={status === null}
                className={`rounded-full border px-2.5 py-1 text-xs ${status === null ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink hover:border-ink"}`}
              >
                All {data.controls.length}
              </button>
              {CoverageStatusSchema.options.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => filter(status === s ? null : s)}
                  aria-pressed={status === s}
                  className={`rounded-full border px-2.5 py-1 text-xs ${status === s ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink hover:border-ink"}`}
                >
                  <span
                    aria-hidden
                    className={`mr-1.5 inline-block size-2 rounded-full ${STATUS[s].bar}`}
                  />
                  {STATUS[s].label} {data.totals[s]}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">
              Not every control applies to every organisation; which ones do is decided in a
              Statement of Applicability, so "not addressed" is a prompt to check, not a failure.
            </p>
          </section>

          {groups.map((group) => (
            <section
              key={group.theme}
              aria-labelledby={`theme-${group.theme}`}
              className="space-y-2"
            >
              <h2
                id={`theme-${group.theme}`}
                className="text-xs font-medium uppercase tracking-wider text-muted"
              >
                {group.theme}
              </h2>
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                {group.rows.map((row) => (
                  <Row key={row.controlId} row={row} titles={titles} />
                ))}
              </ul>
            </section>
          ))}
          {status && groups.length === 0 && (
            <p className="text-sm text-muted">
              No controls are {STATUS[status].label.toLowerCase()}.
            </p>
          )}
        </>
      )}
    </main>
  );
};

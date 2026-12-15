import { CoverageStatusSchema, totalsByTheme } from "@policy-copilot/core";
import { MagnifyingGlassIcon } from "@radix-ui/react-icons";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { coverageByTheme } from "../analysis.ts";
import { ThemeAccordion, ThemeSection } from "../components/controls/ThemeSection.tsx";
import { AnalyseRow } from "../components/overview/AnalyseRow.tsx";
import { STATUS } from "../components/overview/CoverageBar.tsx";
import { CoverageSummaryCard } from "../components/overview/CoverageSummaryCard.tsx";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import {
  Callout,
  Card,
  Flex,
  SegmentedControl,
  Skeleton,
  Text,
  TextField,
} from "../components/ui/index.ts";
import { useCoverage, useFramework } from "../queries.ts";

/** Placeholder rows in the shape of the tables, while coverage loads. */
const LoadingTables = () => (
  <div className="space-y-2" aria-busy="true" aria-label="Loading coverage">
    <Skeleton width="160px" height="20px" />
    <Card size="1">
      <Flex direction="column" gap="3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height="20px" />
        ))}
      </Flex>
    </Card>
  </div>
);

/** Annex A coverage across every policy, from each one's latest stored analysis. */
export const CoveragePage = () => {
  const coverage = useCoverage();
  const framework = useFramework();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  // Themes the user has folded away. Everything else is open: this is the detailed view.
  const [closed, setClosed] = useState<string[]>([]);
  const parsed = CoverageStatusSchema.safeParse(params.get("status"));
  const status = parsed.success ? parsed.data : null;

  const error = coverage.error ?? framework.error;
  const data = coverage.data;
  const titles = new Map(data?.policies.map((p) => [p.id, p.title]));
  const needsAnalysis = data?.policies.filter((p) => p.analysis !== "current") ?? [];
  const needle = query.trim().toLowerCase();
  const groups =
    data && framework.data
      ? coverageByTheme(data, framework.data, status)
          .map((group) => ({
            ...group,
            rows: group.rows.filter(
              (row) =>
                !needle ||
                row.controlId.toLowerCase().includes(needle) ||
                row.control.title.toLowerCase().includes(needle),
            ),
          }))
          .filter((group) => group.rows.length > 0)
      : [];

  const totals = new Map(
    data && framework.data
      ? totalsByTheme(data, framework.data).map((t) => [t.theme, t.totals])
      : [],
  );
  // A new search or filter opens every theme with a match again; folding still works after.
  const filterKey = `${needle}|${status ?? ""}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (filterKey !== lastFilterKey) {
    setLastFilterKey(filterKey);
    setClosed([]);
  }
  const shownThemes = groups.map((g) => g.theme);
  const expanded = shownThemes.filter((theme) => !closed.includes(theme));

  const filter = (next: string) =>
    setParams(next === "all" ? {} : { status: next }, { replace: true });

  return (
    <main className="min-h-screen space-y-6 px-4 py-6 md:px-10 md:py-8">
      <h1 className="sr-only">Coverage</h1>

      {error && <ErrorNotice error={error} />}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {needsAnalysis.length > 0 && (
            <Callout.Root color="amber">
              <Callout.Text>
                Until these are analysed, coverage leaves them out or uses an older result.
              </Callout.Text>
              <ul className="mt-1 space-y-3">
                {needsAnalysis.map((p) => (
                  <AnalyseRow key={p.id} policy={p} />
                ))}
              </ul>
            </Callout.Root>
          )}

          <Flex align="center" gap="3" wrap="wrap">
            <TextField.Root
              placeholder="Search controls"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search controls by id or title"
              className="w-full sm:w-64"
            >
              <TextField.Slot>
                <MagnifyingGlassIcon />
              </TextField.Slot>
            </TextField.Root>
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl.Root value={status ?? "all"} onValueChange={filter}>
                <SegmentedControl.Item value="all">
                  All {data?.controls.length ?? ""}
                </SegmentedControl.Item>
                {CoverageStatusSchema.options.map((s) => (
                  <SegmentedControl.Item key={s} value={s}>
                    {STATUS[s].label} {data?.totals[s] ?? ""}
                  </SegmentedControl.Item>
                ))}
              </SegmentedControl.Root>
            </div>
          </Flex>

          {(coverage.isPending || framework.isPending) && !error && <LoadingTables />}

          {data?.policies.length === 0 && (
            <Text as="p" size="2" color="gray">
              No policies yet.{" "}
              <Link to="/" className="text-accent hover:underline">
                Import one
              </Link>{" "}
              and analyse it to see coverage here.
            </Text>
          )}

          {groups.length > 0 && (
            <ThemeAccordion
              open={expanded}
              onOpenChange={(next) => setClosed(shownThemes.filter((t) => !next.includes(t)))}
            >
              {groups.map((group) => {
                const themeTotals = totals.get(group.theme);
                return (
                  themeTotals && (
                    <ThemeSection
                      key={group.theme}
                      theme={group.theme}
                      totals={themeTotals}
                      rows={group.rows}
                      titles={titles}
                    />
                  )
                );
              })}
            </ThemeAccordion>
          )}
          {data && framework.data && groups.length === 0 && data.policies.length > 0 && (
            <Text as="p" size="2" color="gray">
              No controls match.
            </Text>
          )}
        </div>

        {data && framework.data && (
          <aside className="space-y-4" aria-label="Summary">
            <CoverageSummaryCard coverage={data} animated={false} />
            <Card size="2">
              <Text as="p" size="2" color="gray">
                Not every control applies to every organisation. Which ones do is decided in a
                Statement of Applicability, so "not addressed" is a prompt to check, not a failure.
              </Text>
            </Card>
          </aside>
        )}
      </div>
    </main>
  );
};

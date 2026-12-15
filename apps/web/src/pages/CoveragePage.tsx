import { CoverageStatusSchema, type CoverageStatus } from "@policy-copilot/core";
import { MagnifyingGlassIcon } from "@radix-ui/react-icons";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { coverageByTheme, type CoverageRow } from "../analysis.ts";
import { AnalyseRow } from "../components/overview/AnalyseRow.tsx";
import { STATUS } from "../components/overview/CoverageBar.tsx";
import { CoverageSummaryCard } from "../components/overview/CoverageSummaryCard.tsx";
import { ThemeCoverageCard } from "../components/overview/ThemeCoverageCard.tsx";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import {
  Badge,
  Callout,
  Card,
  Flex,
  Heading,
  SegmentedControl,
  Skeleton,
  Table,
  Text,
  TextField,
} from "../components/ui/index.ts";
import { useCoverage, useFramework } from "../queries.ts";

const BADGE: Record<CoverageStatus, "jade" | "amber" | "red" | "gray"> = {
  covered: "jade",
  partial: "amber",
  gap: "red",
  unaddressed: "gray",
};

const PolicyLinks = ({
  row,
  titles,
}: {
  row: CoverageRow;
  titles: ReadonlyMap<string, string>;
}) => {
  if (row.coveredBy.length === 0 && row.gapIn.length === 0) return <Text color="gray">–</Text>;
  const link = (id: string, note?: string) => (
    <Link to={`/documents/${id}`} className="text-accent hover:underline">
      {titles.get(id) ?? "Untitled"}
      {note && <span className="text-muted"> ({note})</span>}
    </Link>
  );
  return (
    <Flex direction="column" gap="1">
      {row.coveredBy.length > 0 && (
        <Text size="2">
          {row.coveredBy.map((c, i) => (
            <span key={c.documentId}>
              {i > 0 && ", "}
              {link(c.documentId, c.coverage === "partial" ? "partial" : undefined)}
            </span>
          ))}
        </Text>
      )}
      {row.gapIn.length > 0 && (
        <Text size="2">
          <Text color="gray">Missing from </Text>
          {row.gapIn.map((id, i) => (
            <span key={id}>
              {i > 0 && ", "}
              {link(id)}
            </span>
          ))}
        </Text>
      )}
    </Flex>
  );
};

const ThemeTable = ({
  theme,
  rows,
  titles,
}: {
  theme: string;
  rows: CoverageRow[];
  titles: ReadonlyMap<string, string>;
}) => (
  <section aria-labelledby={`theme-${theme}`} className="space-y-2">
    <Flex align="baseline" gap="2">
      <Heading size="3" as="h2" id={`theme-${theme}`}>
        {theme}
      </Heading>
      <Text size="2" color="gray">
        {rows.length} {rows.length === 1 ? "control" : "controls"}
      </Text>
    </Flex>
    <Table.Root variant="surface" layout="fixed">
      <Table.Header>
        <Table.Row>
          <Table.ColumnHeaderCell width="9%">Control</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="39%">Title</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="14%">Status</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="38%">Policies</Table.ColumnHeaderCell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {rows.map((row) => (
          <Table.Row key={row.controlId} align="center">
            <Table.RowHeaderCell>
              <span className="font-mono text-xs text-muted">{row.controlId}</span>
            </Table.RowHeaderCell>
            <Table.Cell>{row.control.title}</Table.Cell>
            <Table.Cell>
              <Badge color={BADGE[row.status]}>{STATUS[row.status].label}</Badge>
            </Table.Cell>
            <Table.Cell>
              <PolicyLinks row={row} titles={titles} />
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  </section>
);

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

  const filter = (next: string) =>
    setParams(next === "all" ? {} : { status: next }, { replace: true });

  return (
    <main className="min-h-screen space-y-6 px-10 py-10">
      <div>
        <Heading size="7" as="h1">
          Coverage
        </Heading>
        <Text as="p" size="2" color="gray" mt="1">
          ISO/IEC 27001:2022 Annex A across all your policies, from each policy's latest analysis.
        </Text>
      </div>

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
              className="w-64"
            >
              <TextField.Slot>
                <MagnifyingGlassIcon />
              </TextField.Slot>
            </TextField.Root>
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

          {groups.map((group) => (
            <ThemeTable key={group.theme} theme={group.theme} rows={group.rows} titles={titles} />
          ))}
          {data && framework.data && groups.length === 0 && data.policies.length > 0 && (
            <Text as="p" size="2" color="gray">
              No controls match.
            </Text>
          )}
        </div>

        {data && framework.data && (
          <aside className="space-y-4" aria-label="Summary">
            <CoverageSummaryCard coverage={data} />
            <ThemeCoverageCard coverage={data} controls={framework.data} />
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

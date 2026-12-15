import { CoverageStatusSchema, type Coverage, type Control } from "@policy-copilot/core";
import { Link } from "react-router";
import { useAnalyseDocument } from "../queries.ts";
import { CoverageBar, STATUS } from "./CoverageBar.tsx";
import { ErrorNotice } from "./ErrorNotice.tsx";
import { Badge, Button, Card, Flex, Heading, Text } from "./ui/index.ts";

const TOP_GAPS = 5;

/** A policy that needs analysing again, with the button to do it. */
export const AnalyseRow = ({ policy }: { policy: Coverage["policies"][number] }) => {
  const analyse = useAnalyseDocument(policy.id);
  return (
    <li className="space-y-1.5">
      <Flex justify="between" align="center" gap="3">
        <div className="min-w-0">
          <Link
            to={`/documents/${policy.id}`}
            className="block truncate text-sm font-medium hover:underline"
          >
            {policy.title}
          </Link>
          <Text size="1" color="gray">
            {policy.analysis === "none" ? "Not analysed yet" : "Edited since its analysis"}
          </Text>
        </div>
        <Button
          size="1"
          variant="soft"
          loading={analyse.isPending}
          onClick={() => analyse.mutate()}
        >
          Analyse
        </Button>
      </Flex>
      {analyse.isError && <ErrorNotice error={analyse.error} />}
    </li>
  );
};

/** Overall coverage: the headline count, the bar, and each status linking to its filter. */
export const CoverageSummaryCard = ({
  coverage,
  details = false,
}: {
  coverage: Coverage;
  /** Link to the Coverage page; off on that page itself. */
  details?: boolean;
}) => {
  const total = coverage.controls.length;
  return (
    <Card size="2">
      <Flex direction="column" gap="3">
        <Flex justify="between" align="baseline">
          <Heading size="3" as="h2">
            Annex A coverage
          </Heading>
          {details && (
            <Link to="/coverage" className="text-sm text-accent hover:underline">
              Details
            </Link>
          )}
        </Flex>
        <Text as="p" size="2" color="gray">
          <Text weight="medium" highContrast className="tabular-nums">
            {coverage.totals.covered} of {total}
          </Text>{" "}
          controls covered, from each policy's latest analysis.
        </Text>
        <CoverageBar totals={coverage.totals} />
        <ul className="divide-y divide-line">
          {CoverageStatusSchema.options.map((s) => (
            <li key={s}>
              <Link
                to={`/coverage?status=${s}`}
                className="flex items-center gap-2.5 py-1.5 text-sm hover:text-accent"
              >
                <span aria-hidden className={`size-2 rounded-[2px] ${STATUS[s].bar}`} />
                {STATUS[s].label}
                <span className="ml-auto tabular-nums text-muted">{coverage.totals[s]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Flex>
    </Card>
  );
};

/**
 * The Policies page's side column: where the framework stands overall and what to do next,
 * both from each policy's latest analysis.
 */
export const PolicyRail = ({
  coverage,
  controls,
}: {
  coverage: Coverage;
  controls: readonly Control[];
}) => {
  const titles = new Map(coverage.policies.map((p) => [p.id, p.title]));
  const byId = new Map(controls.map((c) => [c.id, c]));
  const pending = coverage.policies.filter((p) => p.analysis !== "current");
  const gaps = coverage.controls.filter((row) => row.status === "gap");

  return (
    <aside className="space-y-4" aria-label="Summary">
      <CoverageSummaryCard coverage={coverage} details />

      {(pending.length > 0 || gaps.length > 0) && (
        <Card size="2">
          <Flex direction="column" gap="4">
            <Heading size="3" as="h2">
              Needs attention
            </Heading>

            {pending.length > 0 && (
              <ul className="space-y-3">
                {pending.map((p) => (
                  <AnalyseRow key={p.id} policy={p} />
                ))}
              </ul>
            )}

            {gaps.length > 0 && (
              <div className="space-y-2">
                <Flex justify="between" align="baseline">
                  <Text size="2" weight="medium">
                    Gaps
                  </Text>
                  <Badge color="red">{gaps.length}</Badge>
                </Flex>
                <ul className="divide-y divide-line">
                  {gaps.slice(0, TOP_GAPS).map((row) => (
                    <li key={row.controlId} className="py-2">
                      <Text as="p" size="2">
                        <span className="mr-1.5 font-mono text-xs text-muted">{row.controlId}</span>
                        {byId.get(row.controlId)?.title ?? row.controlId}
                      </Text>
                      <Text as="p" size="1" color="gray">
                        Missing from{" "}
                        {row.gapIn.map((id, i) => (
                          <span key={id}>
                            {i > 0 && ", "}
                            <Link to={`/documents/${id}`} className="text-accent hover:underline">
                              {titles.get(id) ?? "Untitled"}
                            </Link>
                          </span>
                        ))}
                      </Text>
                    </li>
                  ))}
                </ul>
                {gaps.length > TOP_GAPS && (
                  <Link to="/coverage?status=gap" className="text-sm text-accent hover:underline">
                    All {gaps.length} gaps
                  </Link>
                )}
              </div>
            )}
          </Flex>
        </Card>
      )}
    </aside>
  );
};

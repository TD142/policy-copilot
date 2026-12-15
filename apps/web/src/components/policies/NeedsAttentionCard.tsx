import type { Control, Coverage } from "@policy-copilot/core";
import { Link } from "react-router";
import { AnalyseRow } from "../overview/AnalyseRow.tsx";
import { Badge, Card, Flex, Heading, Text } from "../ui/index.ts";

const TOP_GAPS = 5;

/** What to do next: policies to analyse again, then the gaps across all policies. */
export const NeedsAttentionCard = ({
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

  if (pending.length === 0 && gaps.length === 0) return null;
  return (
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
  );
};

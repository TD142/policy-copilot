import { CoverageStatusSchema, type Coverage } from "@policy-copilot/core";
import { Link } from "react-router";
import { Card, Flex, Heading, Text } from "../ui/index.ts";
import { CoverageBar, STATUS } from "./CoverageBar.tsx";

/** Overall coverage: the headline count, the bar, and each status linking to its filter. */
export const CoverageSummaryCard = ({
  coverage,
  details = false,
  animated = true,
}: {
  coverage: Coverage;
  animated?: boolean;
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
        <CoverageBar totals={coverage.totals} animated={animated} />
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

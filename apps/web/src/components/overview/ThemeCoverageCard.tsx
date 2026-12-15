import type { Control, Coverage } from "@policy-copilot/core";
import { totalsByTheme } from "@policy-copilot/core";
import { Card, Flex, Heading, Text } from "../ui/index.ts";
import { CoverageBar } from "./CoverageBar.tsx";

/** Each Annex A theme with its own coverage bar and gap count. */
export const ThemeCoverageCard = ({
  coverage,
  controls,
}: {
  coverage: Coverage;
  controls: readonly Control[];
}) => (
  <Card size="2">
    <Flex direction="column" gap="4">
      <div>
        <Heading size="3" as="h2">
          Coverage by theme
        </Heading>
        <Text size="2" color="gray">
          Annex A groups its 93 controls into four themes.
        </Text>
      </div>
      <ul className="space-y-4">
        {totalsByTheme(coverage, controls).map(({ theme, totals, controls: count }) => (
          <li key={theme} className="space-y-1.5">
            <Flex justify="between" align="baseline">
              <Text size="2" weight="medium">
                {theme}
              </Text>
              <Text size="2" color="gray" className="tabular-nums">
                {totals.covered + totals.partial} of {count} mapped
                {totals.gap > 0 && (
                  <Text color="red" weight="medium">
                    {" "}
                    · {totals.gap} {totals.gap === 1 ? "gap" : "gaps"}
                  </Text>
                )}
              </Text>
            </Flex>
            <CoverageBar totals={totals} />
          </li>
        ))}
      </ul>
    </Flex>
  </Card>
);

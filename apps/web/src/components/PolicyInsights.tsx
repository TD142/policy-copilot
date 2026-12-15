import { ThemeSchema, type Control, type Coverage, type Theme } from "@policy-copilot/core";
import { Link } from "react-router";
import { mappedByPolicyAndTheme, totalsByTheme } from "../analysis.ts";
import { CoverageBar } from "./CoverageBar.tsx";
import { Card, Flex, Heading, Text } from "./ui/index.ts";

const SHORT: Record<Theme, string> = {
  Organizational: "Org.",
  People: "People",
  Physical: "Physical",
  Technological: "Tech.",
};

export const ThemeCoverage = ({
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

const PolicyThemeGrid = ({
  coverage,
  controls,
}: {
  coverage: Coverage;
  controls: readonly Control[];
}) => {
  const mapped = mappedByPolicyAndTheme(coverage, controls);
  // Shade against the busiest cell, so the grid shows where each policy's weight sits.
  const max = Math.max(1, ...[...mapped.values()].flatMap((counts) => Object.values(counts)));
  const analysed = coverage.policies.filter((p) => p.analysis !== "none");

  return (
    <Card size="2">
      <Flex direction="column" gap="4">
        <div>
          <Heading size="3" as="h2">
            Policies by theme
          </Heading>
          <Text size="2" color="gray">
            Controls each policy maps in each theme.
          </Text>
        </div>
        {analysed.length === 0 ? (
          <Text size="2" color="gray">
            Analyse a policy to see it here.
          </Text>
        ) : (
          <table className="w-full table-fixed border-separate border-spacing-1 text-sm">
            <thead>
              <tr>
                <th scope="col" className="w-1/3">
                  <span className="sr-only">Policy</span>
                </th>
                {ThemeSchema.options.map((theme) => (
                  <th
                    key={theme}
                    scope="col"
                    title={theme}
                    className="pb-1 text-xs font-medium text-muted"
                  >
                    <span aria-hidden>{SHORT[theme]}</span>
                    <span className="sr-only">{theme}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {analysed.map((policy) => (
                <tr key={policy.id}>
                  <th scope="row" className="truncate pr-2 text-left font-normal">
                    <Link to={`/documents/${policy.id}`} className="hover:underline">
                      {/* Every row is a policy, so the word adds nothing here. */}
                      {policy.title.replace(/\s+policy$/i, "")}
                    </Link>
                  </th>
                  {ThemeSchema.options.map((theme) => {
                    const count = mapped.get(policy.id)?.[theme] ?? 0;
                    const share = count / max;
                    return (
                      <td
                        key={theme}
                        className="h-9 rounded-sm text-center tabular-nums"
                        style={{
                          // Never fully transparent, so an empty cell still reads as a cell.
                          background: `color-mix(in srgb, var(--color-accent) ${Math.round(6 + share * 74)}%, var(--color-surface))`,
                          color: share > 0.5 ? "white" : undefined,
                        }}
                      >
                        {count || <span className="text-muted">·</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Flex>
    </Card>
  );
};

/** The widgets under the policy table: how each Annex A theme stands, and who covers what. */
export const PolicyInsights = ({
  coverage,
  controls,
}: {
  coverage: Coverage;
  controls: readonly Control[];
}) => (
  <div className="grid gap-4 lg:grid-cols-2">
    <ThemeCoverage coverage={coverage} controls={controls} />
    <PolicyThemeGrid coverage={coverage} controls={controls} />
  </div>
);

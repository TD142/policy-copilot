import type { Coverage } from "@policy-copilot/core";
import { Heading, Text } from "../ui/index.ts";

const greeting = (hour: number) =>
  hour < 5
    ? "Good evening"
    : hour < 12
      ? "Good morning"
      : hour < 18
        ? "Good afternoon"
        : "Good evening";

/** Where things stand, in a sentence: how much of Annex A is covered and what needs doing. */
export const statusLine = (coverage: Coverage) => {
  const total = coverage.controls.length;
  const covered = `${coverage.totals.covered} of ${total} Annex A controls are covered.`;
  const gaps = coverage.totals.gap;
  // The policies those uncovered controls are missing from, not every policy with any gap.
  const withGaps = new Set(
    coverage.controls.filter((row) => row.status === "gap").flatMap((row) => row.gapIn),
  ).size;
  const pending = coverage.policies.filter((p) => p.analysis !== "current").length;
  const todo = [
    gaps > 0 &&
      `${gaps} ${gaps === 1 ? "gap" : "gaps"} across ${withGaps} ${withGaps === 1 ? "policy" : "policies"} ${gaps === 1 ? "needs" : "need"} attention`,
    pending > 0 && `${pending} ${pending === 1 ? "policy needs" : "policies need"} analysing`,
  ].filter(Boolean);
  return todo.length ? `${covered} ${todo.join(", and ")}.` : `${covered} Nothing needs attention.`;
};

export const Greeting = ({ coverage, now = new Date() }: { coverage: Coverage; now?: Date }) => (
  <div>
    <Heading size="6" as="h1" className="animate-rise-in">
      {greeting(now.getHours())}
    </Heading>
    {/* Follows the greeting a beat later. */}
    <Text as="p" size="3" color="gray" mt="1" className="animate-rise-in [animation-delay:150ms]">
      {statusLine(coverage)}
    </Text>
  </div>
);

import type { Coverage, CoverageStatus, Theme } from "@policy-copilot/core";
import { ChevronDownIcon } from "@radix-ui/react-icons";
import { Accordion } from "radix-ui";
import type { ReactNode } from "react";
import type { CoverageRow } from "../../analysis.ts";
import { CoverageBar, STATUS } from "../overview/CoverageBar.tsx";
import { Badge, Table, Text } from "../ui/index.ts";
import { PolicyLinks } from "./PolicyLinks.tsx";

const BADGE: Record<CoverageStatus, "jade" | "amber" | "red" | "gray"> = {
  covered: "jade",
  partial: "amber",
  gap: "red",
  unaddressed: "gray",
};

/**
 * One Annex A theme as an accordion item: the header is the theme's summary (bar, mapped,
 * gaps), the body its controls. Must sit inside an Accordion.Root.
 */
export const ThemeSection = ({
  theme,
  totals,
  rows,
  titles,
}: {
  theme: Theme;
  /** The whole theme's totals, whatever the filter shows. */
  totals: Coverage["totals"];
  rows: CoverageRow[];
  titles: ReadonlyMap<string, string>;
}) => {
  const count = totals.covered + totals.partial + totals.gap + totals.unaddressed;
  return (
    <Accordion.Item
      value={theme}
      className="overflow-hidden rounded-(--radius-4) border border-line bg-panel"
    >
      <Accordion.Header asChild>
        <h2>
          <Accordion.Trigger className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 px-4 py-3 text-left hover:bg-(--gray-a2) sm:grid-cols-[12rem_1fr_13rem_1rem]">
            <Text weight="medium">{theme}</Text>
            <div className="order-last col-span-2 sm:order-none sm:col-span-1">
              {/* The Coverage page is for reading detail, so nothing animates here. */}
              <CoverageBar totals={totals} animated={false} />
            </div>
            <Text size="2" color="gray" className="text-right tabular-nums">
              {totals.covered + totals.partial} of {count} mapped
              {totals.gap > 0 && (
                <Text color="red" weight="medium">
                  {" "}
                  · {totals.gap} {totals.gap === 1 ? "gap" : "gaps"}
                </Text>
              )}
            </Text>
            <ChevronDownIcon
              aria-hidden
              className="hidden text-muted transition-transform group-data-[state=open]:rotate-180 sm:block"
            />
          </Accordion.Trigger>
        </h2>
      </Accordion.Header>
      <Accordion.Content className="border-t border-line">
        <Table.Root variant="ghost" layout={{ initial: "auto", md: "fixed" }}>
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeaderCell width="9%">Control</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell width="39%">Title</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell width="14%">Status</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell width="38%" className="hidden md:table-cell">
                Policies
              </Table.ColumnHeaderCell>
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
                <Table.Cell className="hidden md:table-cell">
                  <PolicyLinks row={row} titles={titles} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Accordion.Content>
    </Accordion.Item>
  );
};

/** The themes as one accordion; `open` lists the expanded themes. */
export const ThemeAccordion = ({
  open,
  onOpenChange,
  children,
}: {
  open: string[];
  onOpenChange: (open: string[]) => void;
  children: ReactNode;
}) => (
  <Accordion.Root type="multiple" value={open} onValueChange={onOpenChange} className="space-y-3">
    {children}
  </Accordion.Root>
);

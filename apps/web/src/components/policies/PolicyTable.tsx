import type { Coverage, DocumentSummary } from "@policy-copilot/core";
import { DotsHorizontalIcon } from "@radix-ui/react-icons";
import { useState, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { PolicyCounts } from "@policy-copilot/core";
import { formatDateTime, formatRelative } from "../../format.ts";
import { CoverageBar } from "../overview/CoverageBar.tsx";
import { Badge, DropdownMenu, Flex, IconButton, Table, Text } from "../ui/index.ts";
import { DeleteDialog, RenameDialog } from "./PolicyDialogs.tsx";

type PolicyStatus = Coverage["policies"][number];

/** Columns that only fit from tablet width up; phones get policy, gaps and date. */
const WIDE = "hidden md:table-cell";

/** When it was analysed; flagged only when that needs doing again. */
const LastAnalysed = ({ status }: { status: PolicyStatus | undefined }) => {
  if (!status?.analysedAt) return <Badge color="gray">Not analysed</Badge>;
  return (
    <Flex align="center" gap="2" wrap="wrap">
      <Text color="gray">
        <time dateTime={status.analysedAt} title={formatDateTime(status.analysedAt)}>
          {formatRelative(status.analysedAt)}
        </time>
      </Text>
      {status.analysis === "stale" && <Badge color="amber">Edited since</Badge>}
    </Flex>
  );
};

const Count = ({
  value,
  alert = false,
  className = "",
}: {
  value: number | undefined;
  alert?: boolean;
  className?: string;
}) => (
  <Table.Cell justify="end" className={`tabular-nums ${className}`}>
    {value === undefined ? (
      <Text color="gray">–</Text>
    ) : (
      <Text
        color={alert && value > 0 ? "red" : undefined}
        weight={alert && value > 0 ? "medium" : undefined}
      >
        {value}
      </Text>
    )}
  </Table.Cell>
);

const PolicyRow = ({
  doc,
  status,
  counts,
  widest,
}: {
  doc: DocumentSummary;
  status: PolicyStatus | undefined;
  counts: PolicyCounts | undefined;
  /** Controls the busiest policy touches, so bar lengths compare across rows. */
  widest: number;
}) => {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const navigate = useNavigate();
  const analysed = !!status?.analysedAt;

  // The whole row opens the policy. The title stays a real link (keyboard, middle-click, open in
  // new tab); clicks on the row's own controls, or inside its dialogs (portalled, so outside the
  // row in the DOM but not in React's tree), are left alone.
  const open = (event: MouseEvent<HTMLTableRowElement>) => {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target) || target.closest("a, button, [role='menuitem']"))
      return;
    void navigate(`/documents/${doc.id}`);
  };

  return (
    <Table.Row align="center" onClick={open} className="cursor-pointer hover:bg-(--gray-a2)">
      <Table.RowHeaderCell>
        <Link
          to={`/documents/${doc.id}`}
          className="font-medium text-accent hover:text-accent-strong hover:underline"
        >
          {doc.title}
        </Link>
      </Table.RowHeaderCell>
      <Table.Cell className={WIDE}>
        {analysed && counts && (
          <div
            style={{
              width: `${((counts.covered + counts.partial + counts.gaps) / widest) * 100}%`,
            }}
          >
            <CoverageBar
              totals={{
                covered: counts.covered,
                partial: counts.partial,
                gap: counts.gaps,
                unaddressed: 0,
              }}
            />
          </div>
        )}
      </Table.Cell>
      <Count value={analysed ? (counts?.covered ?? 0) : undefined} className={WIDE} />
      <Count value={analysed ? (counts?.partial ?? 0) : undefined} className={WIDE} />
      <Count value={analysed ? (counts?.gaps ?? 0) : undefined} alert />
      <Table.Cell>
        <LastAnalysed status={status} />
      </Table.Cell>
      <Table.Cell justify="end">
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            <IconButton variant="ghost" color="gray" aria-label={`Actions for ${doc.title}`}>
              <DotsHorizontalIcon />
            </IconButton>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Item onSelect={() => setDialog("rename")}>Rename</DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item color="red" onSelect={() => setDialog("delete")}>
              Delete
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
        <RenameDialog
          doc={doc}
          open={dialog === "rename"}
          onOpenChange={(open) => setDialog(open ? "rename" : null)}
        />
        <DeleteDialog
          doc={doc}
          open={dialog === "delete"}
          onOpenChange={(open) => setDialog(open ? "delete" : null)}
        />
      </Table.Cell>
    </Table.Row>
  );
};

/** The policies, with each one's coverage from its latest analysis and a row menu. */
export const PolicyTable = ({
  docs,
  statuses,
  counts,
}: {
  docs: readonly DocumentSummary[];
  statuses: ReadonlyMap<string, PolicyStatus>;
  counts: ReadonlyMap<string, PolicyCounts>;
}) => {
  const widest = Math.max(1, ...[...counts.values()].map((c) => c.covered + c.partial + c.gaps));
  return (
    <Table.Root
      variant="surface"
      layout={{ initial: "auto", md: "fixed" }}
      // Short headers in narrow columns must not break mid-word ("Covere / d").
      className="[&_thead_th]:whitespace-nowrap"
    >
      <Table.Header>
        <Table.Row>
          <Table.ColumnHeaderCell width="28%">Policy</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="16%" className={WIDE}>
            Coverage
          </Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="9%" justify="end" className={WIDE}>
            Covered
          </Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="9%" justify="end" className={WIDE}>
            Partial
          </Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="9%" justify="end">
            Gaps
          </Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="23%">Last analysed</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell width="6%">
            <span className="sr-only">Actions</span>
          </Table.ColumnHeaderCell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {docs.map((doc) => (
          <PolicyRow
            key={doc.id}
            doc={doc}
            status={statuses.get(doc.id)}
            counts={counts.get(doc.id)}
            widest={widest}
          />
        ))}
        {docs.length === 0 && (
          <Table.Row>
            <Table.Cell colSpan={7}>
              <Text color="gray">No policies match.</Text>
            </Table.Cell>
          </Table.Row>
        )}
      </Table.Body>
    </Table.Root>
  );
};

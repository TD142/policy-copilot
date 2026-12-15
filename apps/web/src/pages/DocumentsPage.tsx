import type { Coverage, DocumentSummary } from "@policy-copilot/core";
import { DotsHorizontalIcon, MagnifyingGlassIcon, UploadIcon } from "@radix-ui/react-icons";
import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { countsByPolicy, type PolicyCounts } from "../analysis.ts";
import { ActivityCard } from "../components/ActivityCard.tsx";
import { CoverageBar } from "../components/CoverageBar.tsx";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { PolicyInsights } from "../components/PolicyInsights.tsx";
import { PolicyRail } from "../components/PolicyRail.tsx";
import {
  AlertDialog,
  Badge,
  Button,
  Card,
  Dialog,
  DropdownMenu,
  Flex,
  Heading,
  IconButton,
  SegmentedControl,
  Skeleton,
  Table,
  Text,
  TextField,
} from "../components/ui/index.ts";
import { formatDateTime, formatRelative } from "../format.ts";
import {
  useCoverage,
  useDeleteDocument,
  useDocuments,
  useFramework,
  useRenameDocument,
  useUploadDocument,
} from "../queries.ts";

const isDocx = (file: File) => file.name.toLowerCase().endsWith(".docx");

/** Imports a .docx from the button or a file dropped anywhere on the page. */
const useImport = () => {
  const navigate = useNavigate();
  const upload = useUploadDocument();
  const [wrongType, setWrongType] = useState(false);

  const send = (file: File | undefined) => {
    if (!file) return;
    setWrongType(!isDocx(file));
    if (!isDocx(file)) return;
    upload.mutate(file, {
      onSuccess: ({ document, warnings }) =>
        navigate(`/documents/${document.id}`, { state: { warnings } }),
    });
  };
  return { send, upload, wrongType };
};

type PolicyStatus = Coverage["policies"][number];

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

const FILTERS = { all: "All", pending: "Needs analysis", gaps: "Has gaps" } as const;
type Filter = keyof typeof FILTERS;

const RenameDialog = ({
  doc,
  open,
  onOpenChange,
}: {
  doc: DocumentSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const rename = useRenameDocument(doc.id);
  const [title, setTitle] = useState(doc.title);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim() === doc.title) return onOpenChange(false);
    rename.mutate(title, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setTitle(doc.title);
        onOpenChange(next);
      }}
    >
      <Dialog.Content maxWidth="440px">
        <Dialog.Title>Rename policy</Dialog.Title>
        <form onSubmit={submit}>
          <Flex direction="column" gap="3">
            <TextField.Root
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              aria-label="Policy title"
            />
            {rename.isError && <ErrorNotice error={rename.error} />}
            <Flex gap="3" justify="end">
              <Dialog.Close>
                <Button type="button" variant="soft" color="gray">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" disabled={!title.trim()} loading={rename.isPending}>
                Save
              </Button>
            </Flex>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
};

const DeleteDialog = ({
  doc,
  open,
  onOpenChange,
}: {
  doc: DocumentSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const remove = useDeleteDocument(doc.id);
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Content maxWidth="440px">
        <AlertDialog.Title>Delete {doc.title}?</AlertDialog.Title>
        <AlertDialog.Description size="2">
          The policy and its analyses are removed. This can't be undone.
        </AlertDialog.Description>
        {remove.isError && <ErrorNotice error={remove.error} />}
        <Flex gap="3" mt="4" justify="end">
          <AlertDialog.Cancel>
            <Button variant="soft" color="gray">
              Cancel
            </Button>
          </AlertDialog.Cancel>
          <Button color="red" loading={remove.isPending} onClick={() => remove.mutate()}>
            Delete
          </Button>
        </Flex>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
};

const Count = ({ value, alert = false }: { value: number | undefined; alert?: boolean }) => (
  <Table.Cell justify="end" className="tabular-nums">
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
  const analysed = !!status?.analysedAt;

  return (
    <Table.Row align="center">
      <Table.RowHeaderCell>
        <Link
          to={`/documents/${doc.id}`}
          className="font-medium text-accent hover:text-accent-strong hover:underline"
        >
          {doc.title}
        </Link>
      </Table.RowHeaderCell>
      <Table.Cell>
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
      <Count value={analysed ? (counts?.covered ?? 0) : undefined} />
      <Count value={analysed ? (counts?.partial ?? 0) : undefined} />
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

export const DocumentsPage = () => {
  const documents = useDocuments();
  const coverage = useCoverage();
  const framework = useFramework();
  const { send, upload, wrongType } = useImport();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const statuses = new Map(coverage.data?.policies.map((p) => [p.id, p]));
  const counts = coverage.data ? countsByPolicy(coverage.data) : new Map<string, PolicyCounts>();
  const matches = (doc: DocumentSummary) => {
    if (!doc.title.toLowerCase().includes(query.trim().toLowerCase())) return false;
    if (filter === "pending") return statuses.get(doc.id)?.analysis !== "current";
    if (filter === "gaps") return (counts.get(doc.id)?.gaps ?? 0) > 0;
    return true;
  };
  const shown = documents.data?.filter(matches) ?? [];
  const widest = Math.max(1, ...[...counts.values()].map((c) => c.covered + c.partial + c.gaps));

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    send(event.dataTransfer.files[0]);
  };

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
      className={`min-h-screen space-y-6 px-10 py-10 ${dragging ? "outline-2 -outline-offset-8 outline-dashed outline-accent" : ""}`}
    >
      <Flex justify="between" align="start" gap="4" wrap="wrap">
        <div>
          <Heading size="7" as="h1">
            Policies
          </Heading>
          <Text as="p" size="2" color="gray" mt="1">
            Word policies mapped to ISO/IEC 27001:2022 Annex A. Drop a .docx anywhere to import it.
          </Text>
        </div>
        <Button size="2" loading={upload.isPending} onClick={() => input.current?.click()}>
          <UploadIcon /> Import .docx
        </Button>
        <input
          ref={input}
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          aria-label="Upload a .docx policy"
          onChange={(e) => {
            send(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </Flex>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {wrongType && <ErrorNotice message="Only Word .docx files can be imported." />}
          {upload.isError && <ErrorNotice error={upload.error} />}
          {documents.isError && <ErrorNotice error={documents.error} />}
          {coverage.isError && <ErrorNotice error={coverage.error} />}
          {documents.isPending && (
            <Card size="1" aria-busy="true" aria-label="Loading policies">
              <Flex direction="column" gap="3">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} height="24px" />
                ))}
              </Flex>
            </Card>
          )}
          {documents.data?.length === 0 && (
            <Text as="p" size="2" color="gray">
              No policies yet. Import one to get started.
            </Text>
          )}

          {!!documents.data?.length && (
            <Flex align="center" gap="3" wrap="wrap">
              <TextField.Root
                placeholder="Search policies"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search policies"
                className="w-64"
              >
                <TextField.Slot>
                  <MagnifyingGlassIcon />
                </TextField.Slot>
              </TextField.Root>
              <SegmentedControl.Root
                value={filter}
                onValueChange={(value) => setFilter(value as Filter)}
              >
                {Object.entries(FILTERS).map(([value, label]) => (
                  <SegmentedControl.Item key={value} value={value}>
                    {label}
                  </SegmentedControl.Item>
                ))}
              </SegmentedControl.Root>
              <Text size="2" color="gray" ml="auto">
                {shown.length === documents.data.length
                  ? `${documents.data.length} policies`
                  : `${shown.length} of ${documents.data.length} policies`}
              </Text>
            </Flex>
          )}

          {!!documents.data?.length && (
            <Table.Root variant="surface" layout="fixed">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell width="28%">Policy</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell width="16%">Coverage</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell width="9%" justify="end">
                    Covered
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell width="9%" justify="end">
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
                {shown.map((doc) => (
                  <PolicyRow
                    key={doc.id}
                    doc={doc}
                    status={statuses.get(doc.id)}
                    counts={counts.get(doc.id)}
                    widest={widest}
                  />
                ))}
                {shown.length === 0 && (
                  <Table.Row>
                    <Table.Cell colSpan={7}>
                      <Text color="gray">No policies match.</Text>
                    </Table.Cell>
                  </Table.Row>
                )}
              </Table.Body>
            </Table.Root>
          )}
          {coverage.data && framework.data && (
            <PolicyInsights coverage={coverage.data} controls={framework.data} />
          )}
          <ActivityCard />
        </div>
        {coverage.data && framework.data && (
          <PolicyRail coverage={coverage.data} controls={framework.data} />
        )}
      </div>
    </main>
  );
};

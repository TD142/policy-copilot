import type { DocumentSummary } from "@policy-copilot/core";
import { MagnifyingGlassIcon, UploadIcon } from "@radix-ui/react-icons";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { countsByPolicy, type PolicyCounts } from "@policy-copilot/core";
import { CoverageSummaryCard } from "../components/overview/CoverageSummaryCard.tsx";
import { ThemeCoverageCard } from "../components/overview/ThemeCoverageCard.tsx";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { ActivityCard } from "../components/policies/ActivityCard.tsx";
import { NeedsAttentionCard } from "../components/policies/NeedsAttentionCard.tsx";
import { PolicyTable } from "../components/policies/PolicyTable.tsx";
import { PolicyThemeGrid } from "../components/policies/PolicyThemeGrid.tsx";
import {
  Button,
  Card,
  Flex,
  Heading,
  SegmentedControl,
  Skeleton,
  Text,
  TextField,
} from "../components/ui/index.ts";
import { useCoverage, useDocuments, useFramework, useUploadDocument } from "../queries.ts";

const isDocx = (file: File) => file.name.toLowerCase().endsWith(".docx");

/** Imports a .docx and opens it. */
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

/**
 * A file dragged anywhere in the window, top bar and sidebar included, is caught here instead
 * of the browser opening it. Drags of text or links are ignored.
 */
const useWindowFileDrop = (onFile: (file: File | undefined) => void) => {
  const [dragging, setDragging] = useState(false);
  const latest = useRef(onFile);
  useEffect(() => {
    latest.current = onFile;
  });

  useEffect(() => {
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(true);
    };
    // relatedTarget is null only when the drag leaves the window.
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(false);
      latest.current(e.dataTransfer?.files[0]);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, []);
  return dragging;
};

const FILTERS = { all: "All", pending: "Needs analysis", gaps: "Has gaps" } as const;
type Filter = keyof typeof FILTERS;

export const DocumentsPage = () => {
  const documents = useDocuments();
  const coverage = useCoverage();
  const framework = useFramework();
  const { send, upload, wrongType } = useImport();
  const dragging = useWindowFileDrop(send);
  const input = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const statuses = new Map(coverage.data?.policies.map((p) => [p.id, p]));
  const counts = coverage.data ? countsByPolicy(coverage.data) : new Map<string, PolicyCounts>();
  const matches = (doc: DocumentSummary) => {
    if (!doc.title.toLowerCase().includes(query.trim().toLowerCase())) return false;
    // Without coverage there is nothing to filter on, and the filters are hidden.
    if (!coverage.data) return true;
    if (filter === "pending") return statuses.get(doc.id)?.analysis !== "current";
    if (filter === "gaps") return (counts.get(doc.id)?.gaps ?? 0) > 0;
    return true;
  };
  const shown = documents.data?.filter(matches) ?? [];
  const overview =
    coverage.data && framework.data ? { coverage: coverage.data, controls: framework.data } : null;

  return (
    <main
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
            <>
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
                {/* The filters need coverage, so they appear once it has loaded. */}
                {coverage.data && (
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
                )}
                <Text size="2" color="gray" ml="auto">
                  {shown.length === documents.data.length
                    ? `${documents.data.length} policies`
                    : `${shown.length} of ${documents.data.length} policies`}
                </Text>
              </Flex>
              <PolicyTable docs={shown} statuses={statuses} counts={counts} />
            </>
          )}

          {overview && (
            <div className="grid gap-4 lg:grid-cols-2">
              <ThemeCoverageCard {...overview} />
              <PolicyThemeGrid {...overview} />
            </div>
          )}
          <ActivityCard />
        </div>

        {overview && (
          <aside className="space-y-4" aria-label="Summary">
            <CoverageSummaryCard coverage={overview.coverage} details />
            <NeedsAttentionCard {...overview} />
          </aside>
        )}
      </div>
    </main>
  );
};

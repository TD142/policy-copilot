import type { DocumentSummary } from "@policy-copilot/core";
import { MagnifyingGlassIcon, UploadIcon } from "@radix-ui/react-icons";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { countsByPolicy, type PolicyCounts } from "@policy-copilot/core";
import { CoverageSummaryCard } from "../components/overview/CoverageSummaryCard.tsx";
import { ThemeCoverageCard } from "../components/overview/ThemeCoverageCard.tsx";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { ActivityCard } from "../components/policies/ActivityCard.tsx";
import { Greeting } from "../components/policies/Greeting.tsx";
import { NeedsAttentionCard } from "../components/policies/NeedsAttentionCard.tsx";
import { PolicyTable } from "../components/policies/PolicyTable.tsx";
import { PolicyThemeGrid } from "../components/policies/PolicyThemeGrid.tsx";
import {
  Button,
  Card,
  Flex,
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
      className={`min-h-screen space-y-6 px-4 py-6 md:px-10 md:py-8 ${dragging ? "outline-2 -outline-offset-8 outline-dashed outline-accent" : ""}`}
    >
      {overview ? <Greeting coverage={overview.coverage} /> : <h1 className="sr-only">Policies</h1>}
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
      {dragging && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-x-0 bottom-8 z-30 flex justify-center"
        >
          <span className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white shadow-lg">
            Drop the .docx to import it
          </span>
        </div>
      )}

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
            <Card size="4">
              <Flex direction="column" align="center" gap="3" py="6">
                <Text size="3" weight="medium">
                  No policies yet
                </Text>
                <Text size="2" color="gray" align="center">
                  Import a Word policy to map it to ISO/IEC 27001:2022 Annex A, or drop a .docx
                  anywhere on this page.
                </Text>
                <Button loading={upload.isPending} onClick={() => input.current?.click()}>
                  <UploadIcon /> Import .docx
                </Button>
              </Flex>
            </Card>
          )}

          {!!documents.data?.length && (
            <>
              <Flex align="center" gap="3" wrap="wrap">
                <TextField.Root
                  placeholder="Search policies"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search policies"
                  className="w-full sm:w-64"
                >
                  <TextField.Slot>
                    <MagnifyingGlassIcon />
                  </TextField.Slot>
                </TextField.Root>
                {/* The filters need coverage, so they appear once it has loaded. */}
                {coverage.data && (
                  <div className="max-w-full overflow-x-auto">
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
                  </div>
                )}
                <Flex align="center" gap="4" ml="auto">
                  <Text size="2" color="gray">
                    {shown.length === documents.data.length
                      ? `${documents.data.length} policies`
                      : `${shown.length} of ${documents.data.length} policies`}
                  </Text>
                  <Button loading={upload.isPending} onClick={() => input.current?.click()}>
                    <UploadIcon /> Import .docx
                  </Button>
                </Flex>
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

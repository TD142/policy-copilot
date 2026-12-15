import type { Analysis, Block, Control, Gap, Mapping } from "@policy-copilot/core";
import type { Editor } from "@tiptap/core";
import { CheckIcon } from "@radix-ui/react-icons";
import { useEffect, useRef, useState } from "react";
import { groupByTheme } from "../../analysis.ts";
import { setHighlightedBlock, showBlock } from "../../editor/citations.ts";
import type { PendingSuggestions } from "../../editor/usePendingSuggestions.ts";
import { formatDateTime } from "../../format.ts";
import { useAnalyseDocument, useFramework, useLatestAnalysis } from "../../queries.ts";
import { ErrorNotice } from "../ErrorNotice.tsx";
import { Badge, Button, Callout, Flex, Heading, Skeleton, Text } from "../ui/index.ts";
import { SuggestAction, SuggestionsContext } from "./SuggestAction.tsx";

const HIGHLIGHT_MS = 2500;

const excerpt = (text: string, max = 140) =>
  text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;

const CoverageBadge = ({ coverage }: { coverage: Mapping["coverage"] }) => (
  <Badge color={coverage === "covered" ? "jade" : "amber"} className="shrink-0">
    {coverage === "covered" ? "Covered" : "Partial"}
  </Badge>
);

const ControlHeading = ({ control }: { control: Control }) => (
  <h4 className="text-sm leading-snug">
    <span className="mr-1.5 font-mono text-xs text-muted">{control.id}</span>
    <span className="font-medium">{control.title}</span>
  </h4>
);

const MappingItem = ({
  mapping,
  blocks,
  onCite,
}: {
  mapping: Mapping & { control: Control };
  blocks: ReadonlyMap<string, Block>;
  onCite: (blockId: string) => void;
}) => (
  <li className="space-y-1.5 py-3">
    <div className="flex items-start justify-between gap-3">
      <ControlHeading control={mapping.control} />
      <CoverageBadge coverage={mapping.coverage} />
    </div>
    <p className="text-sm text-muted">{mapping.rationale}</p>
    <div className="flex flex-wrap gap-1.5">
      {mapping.citations.map((blockId) => {
        const block = blocks.get(blockId);
        return (
          <Button
            key={blockId}
            size="1"
            variant="surface"
            color="gray"
            onClick={() => onCite(blockId)}
            title={block ? excerpt(block.text) : undefined}
            aria-label={`Show cited paragraph ${blockId}`}
            className="font-mono"
          >
            {blockId}
          </Button>
        );
      })}
    </div>
    {mapping.coverage === "partial" && (
      <SuggestAction controlId={mapping.controlId} label="Strengthen" />
    )}
  </li>
);

const GapItem = ({ gap }: { gap: Gap & { control: Control } }) => (
  <li className="space-y-1 py-3">
    <ControlHeading control={gap.control} />
    <p className="text-sm text-muted">{gap.reason}</p>
    <SuggestAction controlId={gap.controlId} label="Suggest wording" />
  </li>
);

const Results = ({
  analysis,
  controls,
  blocks,
  onCite,
}: {
  analysis: Analysis;
  controls: readonly Control[];
  blocks: ReadonlyMap<string, Block>;
  onCite: (blockId: string) => void;
}) => {
  const mappingGroups = groupByTheme(analysis.mappings, controls);
  const gapGroups = groupByTheme(analysis.gaps, controls);

  return (
    <div className="space-y-6">
      <section aria-labelledby="mapped-heading">
        <Heading size="2" as="h3" id="mapped-heading">
          Mapped controls{" "}
          <Text color="gray" weight="regular">
            {analysis.mappings.length}
          </Text>
        </Heading>
        {mappingGroups.length === 0 && (
          <p className="mt-2 text-sm text-muted">No controls were mapped.</p>
        )}
        {mappingGroups.map((group) => (
          <div key={group.theme} className="mt-3">
            <h4 className="text-xs font-medium text-accent">{group.theme}</h4>
            <ul className="divide-y divide-line">
              {group.items.map((mapping) => (
                <MappingItem
                  key={mapping.controlId}
                  mapping={mapping}
                  blocks={blocks}
                  onCite={onCite}
                />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="gaps-heading">
        <Heading size="2" as="h3" id="gaps-heading">
          Gaps{" "}
          <Text color={analysis.gaps.length ? "red" : "gray"} weight="regular">
            {analysis.gaps.length}
          </Text>
        </Heading>
        <p className="mt-1 text-xs text-muted">
          Controls this policy should address but doesn&apos;t.
        </p>
        {gapGroups.map((group) => (
          <div key={group.theme} className="mt-3">
            <h4 className="text-xs font-medium text-accent">{group.theme}</h4>
            <ul className="divide-y divide-line">
              {group.items.map((gap) => (
                <GapItem key={gap.controlId} gap={gap} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <footer className="space-y-1 border-t border-line pt-3 text-xs text-muted">
        {analysis.dropped > 0 && (
          <p>
            {analysis.dropped} suggested {analysis.dropped === 1 ? "mapping" : "mappings"} removed
            because {analysis.dropped === 1 ? "it" : "they"} cited a control or paragraph that
            doesn&apos;t exist.
          </p>
        )}
        <p>
          {analysis.model} · {formatDateTime(analysis.createdAt)}
        </p>
      </footer>
    </div>
  );
};

/**
 * Maps the saved document to Annex A controls. Unsaved edits are saved first, because the
 * analysis (and its citations) is of the stored text.
 */
export const AnalysisPanel = ({
  documentId,
  blocks,
  editor,
  saveIfDirty,
  suggestions,
}: {
  documentId: string;
  blocks: readonly Block[];
  editor: Editor | null;
  saveIfDirty: () => Promise<void>;
  suggestions: PendingSuggestions;
}) => {
  const framework = useFramework();
  const latest = useLatestAnalysis(documentId);
  const analyse = useAnalyseDocument(documentId);
  const [missing, setMissing] = useState<string | null>(null);
  const clearTimer = useRef<number>(undefined);

  useEffect(() => () => window.clearTimeout(clearTimer.current), []);

  const blocksById = new Map(blocks.map((b) => [b.id, b]));
  const analysis = latest.data?.analysis ?? null;
  const stale = latest.data ? !latest.data.current : false;
  const upToDate = !!analysis && !stale && !analyse.isPending;

  const run = async () => {
    try {
      await saveIfDirty();
    } catch {
      return; // The editor shows the save error.
    }
    analyse.mutate();
  };

  const onCite = (blockId: string) => {
    if (!editor) return;
    const found = showBlock(editor, blockId);
    setMissing(found ? null : blockId);
    window.clearTimeout(clearTimer.current);
    if (found) {
      clearTimer.current = window.setTimeout(() => setHighlightedBlock(editor, null), HIGHLIGHT_MS);
    }
  };

  return (
    <SuggestionsContext.Provider
      value={{ ...suggestions, documentId, saveIfDirty, showBlock: onCite }}
    >
      <div className="space-y-4 p-5">
        <Flex justify="between" align="center" gap="3">
          <Heading size="3" as="h2">
            ISO 27001 mapping
          </Heading>
          {upToDate ? (
            // Analysing unchanged text would only return the stored result, so say so instead.
            <span title="The text hasn't changed since this analysis. Edit it to analyse again.">
              <Button variant="soft" color="gray" disabled>
                <CheckIcon /> Up to date
              </Button>
            </span>
          ) : (
            <Button
              variant="soft"
              onClick={() => void run()}
              disabled={!editor}
              loading={analyse.isPending}
            >
              {analysis ? "Analyse again" : "Analyse"}
            </Button>
          )}
        </Flex>

        {analyse.isPending && (
          <div aria-live="polite" className="space-y-3">
            <Text as="p" size="2" color="gray">
              Reading the policy against all 93 Annex A controls. This takes about ten seconds.
            </Text>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} height="56px" />
            ))}
          </div>
        )}
        {analyse.isError && <ErrorNotice error={analyse.error} />}
        {(latest.isError || framework.isError) && (
          <ErrorNotice error={latest.error ?? framework.error} />
        )}

        {stale && analysis && !analyse.isPending && (
          <Callout.Root color="amber" size="1">
            <Callout.Text>
              The text has changed since this analysis. Analyse again to update it.
            </Callout.Text>
          </Callout.Root>
        )}
        {suggestions.problem && (
          <p role="status" className="text-sm text-muted">
            {suggestions.problem}
          </p>
        )}
        {missing && (
          <p role="status" className="text-sm text-muted">
            Paragraph <span className="font-mono">{missing}</span> is no longer in the document.
          </p>
        )}

        {!analysis && latest.isSuccess && !analyse.isPending && (
          <p className="text-sm text-muted">
            Suggests which Annex A controls this policy covers, citing the paragraphs that cover
            them, and which relevant controls it misses.
          </p>
        )}

        {analysis && framework.data && (
          <Results
            analysis={analysis}
            controls={framework.data}
            blocks={blocksById}
            onCite={onCite}
          />
        )}
      </div>
    </SuggestionsContext.Provider>
  );
};

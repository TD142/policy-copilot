import type { Analysis, Block, Control, Gap, Mapping } from "@policy-copilot/core";
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";
import { groupByTheme } from "../analysis.ts";
import { setHighlightedBlock, showBlock } from "../editor/citations.ts";
import type { PendingSuggestions } from "../editor/usePendingSuggestions.ts";
import { formatDateTime } from "../format.ts";
import { useAnalyseDocument, useFramework, useLatestAnalysis } from "../queries.ts";
import { ErrorNotice } from "./ErrorNotice.tsx";
import { SuggestAction, SuggestionsContext } from "./SuggestAction.tsx";

const HIGHLIGHT_MS = 2500;

const excerpt = (text: string, max = 140) =>
  text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;

const CoverageBadge = ({ coverage }: { coverage: Mapping["coverage"] }) => (
  <span
    className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
      coverage === "covered" ? "bg-accent-soft text-accent-strong" : "bg-warn-soft text-warn"
    }`}
  >
    {coverage === "covered" ? "Covered" : "Partial"}
  </span>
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
          <button
            key={blockId}
            type="button"
            onClick={() => onCite(blockId)}
            title={block ? excerpt(block.text) : undefined}
            aria-label={`Show cited paragraph ${blockId}`}
            className="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-ink hover:border-accent hover:text-accent"
          >
            {blockId}
          </button>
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
        <h3
          id="mapped-heading"
          className="text-xs font-semibold tracking-wide text-muted uppercase"
        >
          Mapped controls · {analysis.mappings.length}
        </h3>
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
        <h3 id="gaps-heading" className="text-xs font-semibold tracking-wide text-muted uppercase">
          Gaps · {analysis.gaps.length}
        </h3>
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
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">ISO 27001 mapping</h2>
          <button
            type="button"
            onClick={() => void run()}
            disabled={analyse.isPending || !editor}
            className="rounded-md border border-accent px-3 py-1.5 text-sm font-medium text-accent hover:bg-accent-soft disabled:opacity-40"
          >
            {analyse.isPending ? "Analysing…" : analysis ? "Analyse again" : "Analyse"}
          </button>
        </div>

        {analyse.isPending && (
          <p aria-live="polite" className="text-sm text-muted">
            Reading the policy against all 93 Annex A controls. This takes about ten seconds.
          </p>
        )}
        {analyse.isError && <ErrorNotice error={analyse.error} />}
        {(latest.isError || framework.isError) && (
          <ErrorNotice error={latest.error ?? framework.error} />
        )}

        {stale && analysis && !analyse.isPending && (
          <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
            The text has changed since this analysis. Analyse again to update it.
          </p>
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

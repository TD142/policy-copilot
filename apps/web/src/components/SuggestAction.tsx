import { createContext, useContext } from "react";
import type { PendingSuggestions } from "../editor/usePendingSuggestions.ts";
import { useSuggest } from "../queries.ts";
import { ErrorNotice } from "./ErrorNotice.tsx";

type SuggestionsContextValue = PendingSuggestions & {
  documentId: string;
  /** Suggestions are drafted from the saved text, so unsaved edits are saved first. */
  saveIfDirty: () => Promise<void>;
  showBlock: (blockId: string) => void;
};

export const SuggestionsContext = createContext<SuggestionsContextValue | null>(null);

const useSuggestions = () => {
  const value = useContext(SuggestionsContext);
  if (!value) throw new Error("SuggestAction must be inside SuggestionsContext.");
  return value;
};

const linkButton = "text-xs font-medium text-accent hover:text-accent-strong disabled:opacity-40";

/** "Suggest wording" for a gap, "Strengthen" for a partial mapping, then Accept / Reject. */
export const SuggestAction = ({ controlId, label }: { controlId: string; label: string }) => {
  const { documentId, saveIfDirty, pending, add, accept, reject, showBlock } = useSuggestions();
  const suggest = useSuggest(documentId, controlId);
  const suggestion = pending.find((s) => s.controlId === controlId);

  const run = async () => {
    try {
      await saveIfDirty();
    } catch {
      return; // The editor shows the save error.
    }
    suggest.mutate(undefined, { onSuccess: add });
  };

  if (suggestion) {
    return (
      <div className="space-y-1.5 rounded-md bg-accent-soft/60 p-2.5">
        <p className="text-xs text-ink">
          {suggestion.kind === "replace" ? "Rewrite" : "New paragraph"} shown in the document.{" "}
          <span className="text-muted">{suggestion.rationale}</span>
        </p>
        <div className="flex gap-3">
          <button type="button" onClick={() => accept(controlId)} className={linkButton}>
            Accept
          </button>
          <button type="button" onClick={() => reject(controlId)} className={linkButton}>
            Reject
          </button>
          <button
            type="button"
            onClick={() => showBlock(suggestion.anchorBlockId)}
            className={linkButton}
          >
            Show
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => void run()}
        disabled={suggest.isPending}
        className={linkButton}
      >
        {suggest.isPending ? "Drafting…" : label}
      </button>
      {suggest.isError && <ErrorNotice error={suggest.error} />}
    </div>
  );
};

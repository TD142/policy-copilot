import { createContext, useContext } from "react";
import type { PendingSuggestions } from "../../editor/usePendingSuggestions.ts";
import { useSuggest } from "../../queries.ts";
import { ErrorNotice } from "../ErrorNotice.tsx";
import { Button, Flex, Text } from "../ui/index.ts";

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
      <div className="space-y-2 rounded-(--radius-2) bg-accent-soft p-2.5">
        <Text as="p" size="1">
          {suggestion.kind === "replace" ? "Rewrite" : "New paragraph"} shown in the document.{" "}
          <Text color="gray">{suggestion.rationale}</Text>
        </Text>
        <Flex gap="2">
          <Button size="1" onClick={() => accept(controlId)}>
            Accept
          </Button>
          <Button size="1" variant="soft" color="gray" onClick={() => reject(controlId)}>
            Reject
          </Button>
          <Button size="1" variant="ghost" onClick={() => showBlock(suggestion.anchorBlockId)}>
            Show
          </Button>
        </Flex>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Button size="1" variant="soft" onClick={() => void run()} loading={suggest.isPending}>
        {label}
      </Button>
      {suggest.isError && <ErrorNotice error={suggest.error} />}
    </div>
  );
};

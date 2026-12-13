import type { Suggestion } from "@policy-copilot/core";
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { showBlock } from "./citations.ts";
import {
  applySuggestion,
  setSuggestions,
  SUGGESTION_ACTION_EVENT,
  type SuggestionAction,
} from "./suggestions.ts";

/**
 * Suggestions waiting for Accept or Reject, at most one per control. Kept in React and mirrored
 * into the editor's overlay; the buttons in the document and in the panel both end up here.
 */
export const usePendingSuggestions = (editor: Editor | null) => {
  const [pending, setPending] = useState<readonly Suggestion[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const pendingRef = useRef(pending);

  useEffect(() => {
    pendingRef.current = pending;
    if (editor && !editor.isDestroyed) setSuggestions(editor, pending);
  }, [editor, pending]);

  const add = useCallback((suggestion: Suggestion) => {
    setProblem(null);
    setPending((current) => [
      ...current.filter((s) => s.controlId !== suggestion.controlId),
      suggestion,
    ]);
  }, []);

  const reject = useCallback((controlId: string) => {
    setPending((current) => current.filter((s) => s.controlId !== controlId));
  }, []);

  const accept = useCallback(
    (controlId: string) => {
      const suggestion = pendingRef.current.find((s) => s.controlId === controlId);
      if (!editor || !suggestion) return;
      if (applySuggestion(editor, suggestion)) {
        setProblem(null);
        if (suggestion.kind === "replace") showBlock(editor, suggestion.anchorBlockId);
      } else {
        setProblem(
          `The paragraph this suggestion for ${controlId} belongs to has been deleted, so it can't be applied.`,
        );
      }
      reject(controlId);
    },
    [editor, reject],
  );

  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onAction = (event: Event) => {
      const { controlId, action } = (event as CustomEvent<SuggestionAction>).detail;
      if (action === "accept") accept(controlId);
      else reject(controlId);
    };
    dom.addEventListener(SUGGESTION_ACTION_EVENT, onAction);
    return () => dom.removeEventListener(SUGGESTION_ACTION_EVENT, onAction);
  }, [editor, accept, reject]);

  return { pending, problem, add, accept, reject };
};

export type PendingSuggestions = ReturnType<typeof usePendingSuggestions>;

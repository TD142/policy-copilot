import type { PolicyDocument } from "@policy-copilot/core";
import { EditorContent, useEditor } from "@tiptap/react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { AnalysisPanel } from "../components/AnalysisPanel.tsx";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { ImportWarnings } from "../components/ImportWarnings.tsx";
import { editorExtensions } from "../editor/extensions.ts";
import { Divider, FormattingToolbar } from "../editor/FormattingToolbar.tsx";
import { usePendingSuggestions } from "../editor/usePendingSuggestions.ts";
import { formatDateTime } from "../format.ts";
import { useDocument, useSaveDocument } from "../queries.ts";

const DocumentEditor = ({ doc, warnings }: { doc: PolicyDocument; warnings: string[] }) => {
  const save = useSaveDocument(doc.id);
  const [dirty, setDirty] = useState(false);
  const [showIds, setShowIds] = useState(false);

  const editor = useEditor({
    extensions: editorExtensions,
    content: doc.content,
    onUpdate: () => setDirty(true),
    editorProps: { attributes: { "aria-label": `${doc.title}, editable document` } },
  });

  const suggestions = usePendingSuggestions(editor);

  // `mutate` is stable; depending on the whole mutation object would re-create this every render.
  const { mutate, isPending } = save;
  const saveNow = useCallback(() => {
    if (!editor || !dirty || isPending) return;
    mutate(editor.getJSON(), { onSuccess: () => setDirty(false) });
  }, [editor, dirty, isPending, mutate]);

  const saveIfDirty = async () => {
    if (!editor || !dirty) return;
    await save.mutateAsync(editor.getJSON());
    setDirty(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        saveNow();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saveNow]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const status = save.isPending
    ? "Saving…"
    : dirty
      ? "Unsaved changes"
      : `Saved ${formatDateTime(save.data?.updatedAt ?? doc.updatedAt)}`;

  return (
    <>
      <div className="sticky top-0 z-10 border-b border-line bg-surface">
        <div className="flex h-12 items-center gap-3 px-5">
          <Link to="/" className="text-sm text-muted hover:text-ink">
            ← Policies
          </Link>
          <h1 className="min-w-0 truncate text-sm font-semibold">{doc.title}</h1>
          <Divider />
          {editor && <FormattingToolbar editor={editor} />}
          <div className="ml-auto flex items-center gap-4">
            <label className="flex items-center gap-1.5 text-xs text-muted">
              <input
                type="checkbox"
                checked={showIds}
                onChange={(e) => setShowIds(e.target.checked)}
                className="accent-accent"
              />
              Block ids
            </label>
            <span aria-live="polite" className="text-xs text-muted">
              {status}
            </span>
            <button
              type="button"
              onClick={saveNow}
              disabled={!dirty || save.isPending}
              className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-40"
            >
              Save
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-start">
        <main className="min-w-0 flex-1 overflow-x-auto">
          <div className="mx-auto w-fit space-y-4 px-6 py-8">
            <ImportWarnings warnings={warnings} />
            {save.isError && <ErrorNotice error={save.error} />}
            <div className={`doc-page ${showIds ? "show-block-ids" : ""}`}>
              <EditorContent editor={editor} />
            </div>
          </div>
        </main>
        <aside
          aria-label="ISO 27001 mapping"
          className="sticky top-12 h-[calc(100vh-3rem)] w-[380px] shrink-0 overflow-y-auto border-l border-line bg-surface"
        >
          <AnalysisPanel
            documentId={doc.id}
            blocks={doc.blocks}
            editor={editor}
            saveIfDirty={saveIfDirty}
            suggestions={suggestions}
          />
        </aside>
      </div>
    </>
  );
};

export const DocumentPage = () => {
  const { id = "" } = useParams();
  const location = useLocation();
  const document = useDocument(id);
  const warnings = (location.state as { warnings?: string[] } | null)?.warnings ?? [];

  if (document.isPending) return <p className="p-10 text-sm text-muted">Loading…</p>;
  if (document.isError) {
    return (
      <div className="mx-auto max-w-3xl p-10">
        <ErrorNotice error={document.error} />
      </div>
    );
  }
  return <DocumentEditor key={document.data.id} doc={document.data} warnings={warnings} />;
};

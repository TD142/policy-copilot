import type { PolicyDocument } from "@policy-copilot/core";
import { useMutation } from "@tanstack/react-query";
import { EditorContent, useEditor } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { DownloadIcon } from "@radix-ui/react-icons";
import { useBlocker, useLocation, useParams } from "react-router";
import { AnalysisPanel } from "../components/document/AnalysisPanel.tsx";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { ImportWarnings } from "../components/document/ImportWarnings.tsx";
import { Button, Callout, Checkbox, Flex, Skeleton, Text } from "../components/ui/index.ts";
import { editorExtensions } from "../editor/extensions.ts";
import { FormattingToolbar } from "../editor/FormattingToolbar.tsx";
import { Outline } from "../editor/Outline.tsx";
import { usePendingSuggestions } from "../editor/usePendingSuggestions.ts";
import { formatDateTime } from "../format.ts";
import { api } from "../api.ts";
import { useDocument, useSaveDocument } from "../queries.ts";

/** Saves pending edits, then downloads the saved policy as a Word file. */
const DownloadDocx = ({
  doc,
  saveIfDirty,
}: {
  doc: PolicyDocument;
  saveIfDirty: () => Promise<void>;
}) => {
  const download = useMutation({
    mutationFn: async () => {
      await saveIfDirty();
      const url = URL.createObjectURL(await api.exportDocx(doc.id));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${doc.title}.docx`;
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  return (
    <>
      <Button
        variant="outline"
        color="gray"
        highContrast
        onClick={() => download.mutate()}
        loading={download.isPending}
        title={download.error?.message}
      >
        <DownloadIcon /> Download .docx
      </Button>
      {download.isError && (
        <Text role="alert" size="1" color="red">
          Download failed
        </Text>
      )}
    </>
  );
};

const DocumentEditor = ({ doc, warnings }: { doc: PolicyDocument; warnings: string[] }) => {
  const save = useSaveDocument(doc.id);
  const [dirty, setDirty] = useState(false);
  const [showIds, setShowIds] = useState(false);
  // Counts edits, so a save that finishes after more typing doesn't mark that typing as saved.
  const edits = useRef(0);

  const editor = useEditor({
    extensions: editorExtensions,
    content: doc.content,
    onUpdate: () => {
      edits.current++;
      setDirty(true);
    },
    editorProps: { attributes: { "aria-label": `${doc.title}, editable document` } },
  });

  const suggestions = usePendingSuggestions(editor);

  // `mutate` is stable; depending on the whole mutation object would re-create this every render.
  const { mutate, isPending } = save;
  const saveNow = useCallback(() => {
    if (!editor || !dirty || isPending) return;
    const sent = edits.current;
    mutate(editor.getJSON(), {
      onSuccess: () => {
        if (edits.current === sent) setDirty(false);
      },
    });
  }, [editor, dirty, isPending, mutate]);

  const saveIfDirty = async () => {
    if (!editor || !dirty) return;
    const sent = edits.current;
    await save.mutateAsync(editor.getJSON());
    if (edits.current === sent) setDirty(false);
  };

  const blocker = useBlocker(dirty);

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
      <div className="sticky top-14 z-10 border-b border-line bg-panel">
        <div className="flex h-12 items-center gap-3 overflow-x-auto px-5">
          <h1 className="sr-only">{doc.title}</h1>
          {editor && <FormattingToolbar editor={editor} />}
          <div className="ml-auto flex items-center gap-4">
            <Text as="label" size="1" color="gray">
              <Flex align="center" gap="2">
                <Checkbox
                  size="1"
                  checked={showIds}
                  onCheckedChange={(v) => setShowIds(v === true)}
                />
                Block ids
              </Flex>
            </Text>
            <Text aria-live="polite" size="1" color="gray">
              {status}
            </Text>
            <DownloadDocx doc={doc} saveIfDirty={saveIfDirty} />
            <Button onClick={saveNow} disabled={!dirty} loading={save.isPending}>
              Save
            </Button>
          </div>
        </div>
      </div>

      {blocker.state === "blocked" && (
        <Callout.Root
          role="alertdialog"
          aria-label="Unsaved changes"
          color="amber"
          size="1"
          mx="5"
          mt="3"
        >
          <Flex align="center" gap="4" wrap="wrap">
            <Callout.Text>You have unsaved changes.</Callout.Text>
            <Button size="1" variant="soft" onClick={() => blocker.reset()}>
              Stay
            </Button>
            <Button size="1" variant="ghost" color="red" onClick={() => blocker.proceed()}>
              Leave without saving
            </Button>
          </Flex>
        </Callout.Root>
      )}

      <div className="flex flex-col lg:flex-row lg:items-start">
        <main className="flex min-w-0 flex-1 self-stretch bg-canvas">
          {/* Only where the page, the outline and the analysis panel all fit side by side. */}
          {editor && (
            <aside className="sticky top-26 hidden max-h-[calc(100vh-6.5rem)] w-60 shrink-0 self-start overflow-y-auto py-8 pl-4 min-[1480px]:block">
              <Outline editor={editor} />
            </aside>
          )}
          {/* Scrolls sideways itself when the page is wider than the room, so the outline beside
              it can stay sticky (an overflow on <main> would make it the scroll container). */}
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div className="mx-auto w-full space-y-4 px-3 py-4 lg:w-fit lg:px-6 lg:py-8">
              <ImportWarnings warnings={warnings} />
              {save.isError && <ErrorNotice error={save.error} />}
              <div className={`doc-page ${showIds ? "show-block-ids" : ""}`}>
                <EditorContent editor={editor} />
              </div>
            </div>
          </div>
        </main>
        <aside
          aria-label="ISO 27001 mapping"
          className="w-full shrink-0 border-t border-line bg-panel lg:sticky lg:top-26 lg:h-[calc(100vh-6.5rem)] lg:w-[380px] lg:overflow-y-auto lg:border-t-0 lg:border-l"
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

  if (document.isPending) {
    return (
      <div
        className="mx-auto max-w-[210mm] space-y-4 p-10"
        aria-busy="true"
        aria-label="Loading policy"
      >
        <Skeleton height="32px" width="60%" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} height="16px" />
        ))}
      </div>
    );
  }
  if (document.isError) {
    return (
      <div className="mx-auto max-w-3xl p-10">
        <ErrorNotice error={document.error} />
      </div>
    );
  }
  return <DocumentEditor key={document.data.id} doc={document.data} warnings={warnings} />;
};

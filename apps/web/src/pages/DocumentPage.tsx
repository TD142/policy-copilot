import type { PolicyDocument } from "@policy-copilot/core";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { editorExtensions } from "../editor/extensions.ts";
import { formatDateTime } from "../format.ts";
import { useDocument, useSaveDocument } from "../queries.ts";

const ToolbarButton = (props: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    aria-label={props.label}
    aria-pressed={props.active}
    title={props.label}
    onMouseDown={(e) => e.preventDefault()}
    onClick={props.onClick}
    className={`h-7 min-w-7 rounded px-1.5 text-sm ${
      props.active ? "bg-accent-soft text-accent-strong" : "text-ink hover:bg-canvas"
    }`}
  >
    {props.children}
  </button>
);

const Divider = () => <span aria-hidden className="mx-1 h-5 w-px bg-line" />;

const FormattingToolbar = ({ editor }: { editor: Editor }) => {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullets: e.isActive("bulletList"),
      numbers: e.isActive("orderedList"),
    }),
  });
  const chain = () => editor.chain().focus();

  return (
    <div role="toolbar" aria-label="Formatting" className="flex items-center gap-0.5">
      <ToolbarButton label="Bold" active={state.bold} onClick={() => chain().toggleBold().run()}>
        <b>B</b>
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        active={state.italic}
        onClick={() => chain().toggleItalic().run()}
      >
        <i className="font-serif">I</i>
      </ToolbarButton>
      <ToolbarButton
        label="Underline"
        active={state.underline}
        onClick={() => chain().toggleUnderline().run()}
      >
        <u>U</u>
      </ToolbarButton>
      <Divider />
      {([1, 2, 3] as const).map((level) => (
        <ToolbarButton
          key={level}
          label={`Heading ${level}`}
          active={state[`h${level}`]}
          onClick={() => chain().toggleHeading({ level }).run()}
        >
          H{level}
        </ToolbarButton>
      ))}
      <Divider />
      <ToolbarButton
        label="Bulleted list"
        active={state.bullets}
        onClick={() => chain().toggleBulletList().run()}
      >
        •≡
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        active={state.numbers}
        onClick={() => chain().toggleOrderedList().run()}
      >
        1≡
      </ToolbarButton>
    </div>
  );
};

const ImportWarnings = ({ warnings }: { warnings: string[] }) => {
  const [open, setOpen] = useState(true);
  if (!open || !warnings.length) return null;
  return (
    <div
      role="status"
      className="flex items-start justify-between gap-4 rounded-md bg-warn-soft px-4 py-3 text-sm text-warn"
    >
      <div>
        <p className="font-medium">Imported with some simplifications</p>
        <ul className="mt-1 list-disc pl-5">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </div>
      <button type="button" onClick={() => setOpen(false)} className="text-xs underline">
        Dismiss
      </button>
    </div>
  );
};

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

  const saveNow = useCallback(() => {
    if (!editor || !dirty || save.isPending) return;
    save.mutate(editor.getJSON(), { onSuccess: () => setDirty(false) });
  }, [editor, dirty, save]);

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

      <div className="mx-auto w-fit space-y-4 py-8">
        <ImportWarnings warnings={warnings} />
        {save.isError && <ErrorNotice error={save.error} />}
        <div className={`doc-page ${showIds ? "show-block-ids" : ""}`}>
          <EditorContent editor={editor} />
        </div>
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

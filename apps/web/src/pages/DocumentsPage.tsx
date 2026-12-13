import type { DocumentSummary } from "@policy-copilot/core";
import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { formatDateTime } from "../format.ts";
import {
  useDeleteDocument,
  useDocuments,
  useRenameDocument,
  useUploadDocument,
} from "../queries.ts";

const isDocx = (file: File) => file.name.toLowerCase().endsWith(".docx");

const UploadZone = () => {
  const navigate = useNavigate();
  const upload = useUploadDocument();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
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

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    send(event.dataTransfer.files[0]);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex items-center justify-between gap-4 rounded-lg border border-dashed px-5 py-4 transition-colors ${
          dragging ? "border-accent bg-accent-soft" : "border-line bg-surface"
        }`}
      >
        <p className="text-sm text-muted">
          {upload.isPending ? "Importing…" : "Drop a Word policy (.docx) here, or"}
        </p>
        <button
          type="button"
          disabled={upload.isPending}
          onClick={() => input.current?.click()}
          className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50"
        >
          Choose file
        </button>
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
      </div>
      {wrongType && <ErrorNotice message="Only Word .docx files can be imported." />}
      {upload.isError && <ErrorNotice error={upload.error} />}
    </div>
  );
};

const rowButton = "text-xs font-medium text-muted hover:text-ink disabled:opacity-40";

/** One policy: opens on click, with Rename (inline) and Delete (confirmed inline). */
const DocumentRow = ({ doc }: { doc: DocumentSummary }) => {
  const rename = useRenameDocument(doc.id);
  const remove = useDeleteDocument(doc.id);
  const [mode, setMode] = useState<"view" | "rename" | "confirmDelete">("view");
  const [title, setTitle] = useState(doc.title);

  const submitRename = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim() === doc.title) return setMode("view");
    rename.mutate(title, { onSuccess: () => setMode("view") });
  };

  if (mode === "rename") {
    return (
      <li className="space-y-2 px-4 py-3">
        <form onSubmit={submitRename} className="flex items-center gap-3">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setMode("view")}
            maxLength={200}
            aria-label="Policy title"
            className="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-1 font-medium focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={!title.trim() || rename.isPending}
            className="text-xs font-medium text-accent hover:text-accent-strong disabled:opacity-40"
          >
            {rename.isPending ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={() => setMode("view")} className={rowButton}>
            Cancel
          </button>
        </form>
        {rename.isError && <ErrorNotice error={rename.error} />}
      </li>
    );
  }

  if (mode === "confirmDelete") {
    return (
      <li className="space-y-2 bg-danger-soft/60 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink">
            Delete <span className="font-medium">{doc.title}</span> and its analyses? This can't be
            undone.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
              className="rounded-md bg-danger px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </button>
            <button type="button" onClick={() => setMode("view")} className={rowButton}>
              Cancel
            </button>
          </div>
        </div>
        {remove.isError && <ErrorNotice error={remove.error} />}
      </li>
    );
  }

  return (
    <li className="group flex items-center gap-4 px-4 hover:bg-canvas/50">
      <Link
        to={`/documents/${doc.id}`}
        className="flex min-w-0 flex-1 items-baseline justify-between gap-4 py-3"
      >
        <span className="truncate font-medium">{doc.title}</span>
        <span className="shrink-0 text-xs text-muted">Edited {formatDateTime(doc.updatedAt)}</span>
      </Link>
      <div className="flex gap-3 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        <button
          type="button"
          onClick={() => {
            setTitle(doc.title);
            setMode("rename");
          }}
          className={rowButton}
          aria-label={`Rename ${doc.title}`}
        >
          Rename
        </button>
        <button
          type="button"
          onClick={() => setMode("confirmDelete")}
          className={rowButton}
          aria-label={`Delete ${doc.title}`}
        >
          Delete
        </button>
      </div>
    </li>
  );
};

export const DocumentsPage = () => {
  const documents = useDocuments();

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-5 py-10">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Policies</h1>
        <p className="text-sm text-muted">
          Upload a policy to edit it and map it to ISO/IEC 27001:2022 Annex A.
        </p>
      </div>

      <UploadZone />

      <section aria-labelledby="documents-heading" className="space-y-2">
        <h2
          id="documents-heading"
          className="text-xs font-medium uppercase tracking-wider text-muted"
        >
          Documents
        </h2>
        {documents.isPending && <p className="text-sm text-muted">Loading…</p>}
        {documents.isError && <ErrorNotice error={documents.error} />}
        {documents.data?.length === 0 && (
          <p className="text-sm text-muted">No documents yet. Upload one above.</p>
        )}
        {!!documents.data?.length && (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {documents.data.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} />
            ))}
          </ul>
        )}
      </section>
    </main>
  );
};

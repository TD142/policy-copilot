import { useRef, useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ErrorNotice } from "../components/ErrorNotice.tsx";
import { formatDateTime } from "../format.ts";
import { useDocuments, useUploadDocument } from "../queries.ts";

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
              <li key={doc.id}>
                <Link
                  to={`/documents/${doc.id}`}
                  className="flex items-baseline justify-between gap-4 px-4 py-3 hover:bg-canvas/50"
                >
                  <span className="font-medium">{doc.title}</span>
                  <span className="shrink-0 text-xs text-muted">
                    Edited {formatDateTime(doc.updatedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
};

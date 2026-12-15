import { useEditorState, type Editor } from "@tiptap/react";
import { useEffect, useState } from "react";
import { outlineOf, type OutlineEntry } from "./outline.ts";

const same = (a: OutlineEntry[], b: OutlineEntry[] | null) =>
  !!b &&
  a.length === b.length &&
  a.every((e, i) => e.blockId === b[i]?.blockId && e.text === b[i]?.text);

/** Where a heading sits in the scrolled page; headings above this line count as passed. */
const READ_LINE = 160;

/** The heading the reader is in: the last one that has scrolled past the reading line. */
const useCurrentHeading = (editor: Editor, entries: OutlineEntry[]) => {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    const update = () => {
      // At the bottom of the page the last headings can never reach the reading line, so the
      // last one on screen counts instead.
      const atBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 2;
      const line = atBottom ? window.innerHeight : READ_LINE;
      let found: string | null = entries[0]?.blockId ?? null;
      for (const entry of entries) {
        const element = editor.view.dom.querySelector(
          `[data-block-id="${CSS.escape(entry.blockId)}"]`,
        );
        if (element && element.getBoundingClientRect().top <= line) found = entry.blockId;
      }
      setCurrent(found);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [editor, entries]);
  return current;
};

/** Word-style navigation pane: the policy's headings, indented by level; click to jump. */
export const Outline = ({ editor }: { editor: Editor }) => {
  const entries = useEditorState({
    editor,
    selector: ({ editor: e }) => outlineOf(e.state.doc),
    equalityFn: same,
  });
  const current = useCurrentHeading(editor, entries);

  const jump = (blockId: string) =>
    editor.view.dom
      .querySelector(`[data-block-id="${CSS.escape(blockId)}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });

  if (entries.length === 0) return null;
  return (
    <nav
      aria-labelledby="outline-heading"
      className="rounded-(--radius-4) border border-line bg-panel p-3"
    >
      <h2 id="outline-heading" className="mb-2 px-2 text-sm font-semibold">
        Outline
      </h2>
      <ul className="space-y-0.5">
        {entries.map((entry) => (
          <li key={entry.blockId}>
            <button
              type="button"
              onClick={() => jump(entry.blockId)}
              aria-current={entry.blockId === current ? "location" : undefined}
              style={{ paddingLeft: `${0.5 + (entry.level - 1) * 0.75}rem` }}
              className={`block w-full truncate rounded-(--radius-2) py-1 pr-2 text-left text-sm ${
                entry.blockId === current
                  ? "bg-accent-soft font-medium text-accent-strong"
                  : "text-muted hover:bg-(--gray-a3) hover:text-ink"
              }`}
              title={entry.text}
            >
              {entry.text}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
};

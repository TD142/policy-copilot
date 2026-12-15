import { useEditorState, type Editor } from "@tiptap/react";
import { FontBoldIcon, FontItalicIcon, ListBulletIcon, UnderlineIcon } from "@radix-ui/react-icons";
import type { ReactNode } from "react";
import { IconButton, Separator } from "../components/ui/index.ts";

const ToolbarButton = (props: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <IconButton
    size="1"
    variant={props.active ? "soft" : "ghost"}
    color={props.active ? undefined : "gray"}
    highContrast={!props.active}
    aria-label={props.label}
    aria-pressed={props.active}
    title={props.label}
    // Keep the editor's selection: a mousedown here would otherwise move focus off the text.
    onMouseDown={(e) => e.preventDefault()}
    onClick={props.onClick}
    className="min-w-7 px-1.5"
  >
    {props.children}
  </IconButton>
);

const Divider = () => <Separator orientation="vertical" mx="2" />;

export const FormattingToolbar = ({ editor }: { editor: Editor }) => {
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
    <div role="toolbar" aria-label="Formatting" className="flex items-center gap-1">
      <ToolbarButton label="Bold" active={state.bold} onClick={() => chain().toggleBold().run()}>
        <FontBoldIcon />
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        active={state.italic}
        onClick={() => chain().toggleItalic().run()}
      >
        <FontItalicIcon />
      </ToolbarButton>
      <ToolbarButton
        label="Underline"
        active={state.underline}
        onClick={() => chain().toggleUnderline().run()}
      >
        <UnderlineIcon />
      </ToolbarButton>
      <Divider />
      {([1, 2, 3] as const).map((level) => (
        <ToolbarButton
          key={level}
          label={`Heading ${level}`}
          active={state[`h${level}`]}
          onClick={() => chain().toggleHeading({ level }).run()}
        >
          <span className="text-xs font-semibold">H{level}</span>
        </ToolbarButton>
      ))}
      <Divider />
      <ToolbarButton
        label="Bulleted list"
        active={state.bullets}
        onClick={() => chain().toggleBulletList().run()}
      >
        <ListBulletIcon />
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        active={state.numbers}
        onClick={() => chain().toggleOrderedList().run()}
      >
        <span className="text-xs font-semibold">1.</span>
      </ToolbarButton>
    </div>
  );
};

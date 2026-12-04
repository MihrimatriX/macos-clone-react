import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  List,
  ListOrdered,
  Strikethrough,
  Underline,
} from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AppProps } from "../os/apps";
import { confirm, openPanel, savePanel } from "../os/dialogs";
import { useFs } from "../os/fs";
import { useCommand, useWindows } from "../os/windows";
import { htmlToText, isRichDoc, sanitizeHtml } from "../ui/sanitize";

const TEXT_TYPES = ["text/", "application/json", "image/svg+xml"];
const FONTS = ["Helvetica", "Times New Roman", "Georgia", "Menlo", "Avenir Next", "Courier New"];
/** execCommand("fontSize") only takes 1–7; these are the point sizes TextEdit's popup shows for them. */
const SIZES: [number, string][] = [
  [1, "9"],
  [2, "10"],
  [3, "12"],
  [4, "14"],
  [5, "18"],
  [6, "24"],
  [7, "36"],
];

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const textToHtml = (text: string) =>
  text
    .split("\n")
    .map((line) => `<div>${escapeHtml(line) || "<br>"}</div>`)
    .join("");

function FormatButton({
  label,
  active,
  onPress,
  children,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      // Keep the selection in the document: a mousedown on the button would otherwise take focus.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPress}
      className={`grid size-6 place-items-center rounded-[5px] ${active ? "bg-selected" : "hover:bg-hover"}`}
    >
      {children}
    </button>
  );
}

export default function TextEdit({ win }: AppProps) {
  const node = useFs((s) => (win.props.fileId ? s.nodes[win.props.fileId] : undefined));
  // null = not edited, so external changes (Terminal, another window) show through until the user types.
  const [draft, setDraft] = useState<string | null>(null);
  // New documents are rich text, as in TextEdit; opened files follow their format.
  const [rich, setRich] = useState(() => (node ? isRichDoc(node.mime, node.content) : true));
  const [, refreshBar] = useState(0);
  const editor = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const { update, close, open } = useWindows.getState();
  const text = draft ?? node?.content ?? "";
  const dirty = draft !== null && (node ? draft !== node.content : draft !== "" && draft !== "<br>");
  const name = node?.name ?? "Untitled";

  useEffect(() => update(win.id, { dirty, title: dirty ? `${name} — Edited` : name }), [update, win.id, dirty, name]);

  // The editable div owns its DOM while the user types. It is filled when it mounts (opening, or Make Rich Text)
  // and rewritten only when the saved content changes from outside.
  // biome-ignore lint/correctness/useExhaustiveDependencies: fill on mount only
  useLayoutEffect(() => {
    if (rich && editor.current) editor.current.innerHTML = sanitizeHtml(draft ?? node?.content ?? "");
  }, [rich]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow outside changes to the file
  useLayoutEffect(() => {
    const el = editor.current;
    if (!el || draft !== null) return;
    const clean = sanitizeHtml(node?.content ?? "");
    if (sanitizeHtml(el.innerHTML) !== clean) el.innerHTML = clean;
  }, [node?.content]);

  // Remember the selection, so commands chosen from the menu bar (which takes focus) still act on it.
  useEffect(() => {
    const onSelection = () => {
      const sel = document.getSelection();
      if (sel?.rangeCount && editor.current?.contains(sel.anchorNode)) {
        range.current = sel.getRangeAt(0).cloneRange();
        refreshBar((n) => n + 1);
      }
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, []);

  const exec = (command: string, value?: string) => {
    const el = editor.current;
    if (!el) return;
    el.focus();
    const sel = document.getSelection();
    if (range.current && sel && !el.contains(sel.anchorNode)) {
      sel.removeAllRanges();
      sel.addRange(range.current);
    }
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(command, false, value);
    setDraft(el.innerHTML);
  };
  const state = (command: string) => {
    try {
      return document.queryCommandState(command);
    } catch {
      return false;
    }
  };
  const value = (command: string) => {
    try {
      return document.queryCommandValue(command);
    } catch {
      return "";
    }
  };

  /** Make Plain Text drops every style, so it asks first, like TextEdit. */
  const toggleRich = async () => {
    if (rich) {
      const ok = await confirm(
        win.id,
        "Convert this document to plain text?",
        "Making a rich text document plain loses all text styles, rulers and images.",
        "OK",
      );
      if (!ok) return;
      setDraft(htmlToText(editor.current?.innerHTML ?? text).replace(/\n$/, ""));
      setRich(false);
    } else {
      setDraft(textToHtml(text));
      setRich(true);
    }
  };

  /** NSSavePanel flow; resolves false when the user cancels. */
  const saveAs = async () => {
    const base = node?.name.replace(/\.[^.]+$/, "") ?? "Untitled";
    const suggested = rich
      ? `${base}.rtf`
      : node?.name.endsWith(".rtf")
        ? `${base}.txt`
        : (node?.name ?? `${base}.txt`);
    const target = await savePanel(win.id, { name: suggested, dirId: node?.parentId ?? undefined });
    if (!target) return false;
    const fs = useFs.getState();
    let id = target.replaces;
    if (id) fs.write(id, text);
    else id = fs.create(target.parentId, target.name, "file", text);
    update(win.id, { props: { ...win.props, fileId: id } });
    setDraft(null);
    return true;
  };

  const save = async () => {
    if (!node) return saveAs();
    useFs.getState().write(node.id, text);
    setDraft(null);
    return true;
  };

  const sizeNow = Number(value("fontSize")) || 3;
  const stepSize = (delta: number) => exec("fontSize", String(Math.min(7, Math.max(1, sizeNow + delta))));

  useCommand(win.id, async (command) => {
    if (command === "save") save();
    if (command === "save-as") saveAs();
    if (command === "save-and-close" && (await save())) close(win.id);
    if (command === "toggle-rich") toggleRich();
    if (command === "open") {
      const ids = await openPanel(win.id, { types: TEXT_TYPES, multiple: true });
      for (const id of ids ?? []) {
        // An untouched, empty window is reused for the first document, as in TextEdit.
        if (!node && !dirty && id === ids?.[0]) {
          const opened = useFs.getState().nodes[id];
          setRich(opened ? isRichDoc(opened.mime, opened.content) : false);
          update(win.id, { props: { ...win.props, fileId: id } });
        } else open("textedit", { fileId: id });
      }
    }
    if (!rich) return;
    if (command === "format-bold") exec("bold");
    if (command === "format-italic") exec("italic");
    if (command === "format-underline") exec("underline");
    if (command === "format-bigger") stepSize(1);
    if (command === "format-smaller") stepSize(-1);
    if (command.startsWith("align-")) exec(`justify${command.slice(6)}`);
  });

  if (!rich)
    return (
      <div className="flex h-full flex-col">
        <textarea
          aria-label="Document"
          spellCheck={false}
          className="flex-1 resize-none bg-surface px-8 py-6 font-mono text-[12px] leading-[1.55] outline-none"
          value={text}
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
    );

  const font = value("fontName").replace(/["']/g, "");
  return (
    <div className="flex h-full flex-col">
      <div
        role="toolbar"
        aria-label="Format"
        className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto border-line border-b bg-[var(--window-solid)] px-2 text-[12px]"
      >
        <select
          aria-label="Font"
          className="h-6 w-32 rounded-[5px] border border-line bg-surface px-1"
          value={FONTS.find((f) => font.startsWith(f)) ?? "Helvetica"}
          onChange={(e) => exec("fontName", e.target.value)}
        >
          {FONTS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <select
          aria-label="Size"
          className="h-6 w-14 rounded-[5px] border border-line bg-surface px-1"
          value={sizeNow}
          onChange={(e) => exec("fontSize", e.target.value)}
        >
          {SIZES.map(([n, pt]) => (
            <option key={n} value={n}>
              {pt}
            </option>
          ))}
        </select>
        <label className="relative grid size-6 place-items-center rounded-[5px] hover:bg-hover" title="Text Color">
          <span className="font-bold underline decoration-2 decoration-[var(--accent)]">A</span>
          <input
            type="color"
            aria-label="Text Color"
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={(e) => exec("foreColor", e.target.value)}
          />
        </label>
        <span className="mx-1 h-4 w-px bg-line" />
        <FormatButton label="Bold" active={state("bold")} onPress={() => exec("bold")}>
          <Bold size={14} />
        </FormatButton>
        <FormatButton label="Italic" active={state("italic")} onPress={() => exec("italic")}>
          <Italic size={14} />
        </FormatButton>
        <FormatButton label="Underline" active={state("underline")} onPress={() => exec("underline")}>
          <Underline size={14} />
        </FormatButton>
        <FormatButton label="Strikethrough" active={state("strikeThrough")} onPress={() => exec("strikeThrough")}>
          <Strikethrough size={14} />
        </FormatButton>
        <span className="mx-1 h-4 w-px bg-line" />
        <FormatButton label="Align Left" active={state("justifyLeft")} onPress={() => exec("justifyLeft")}>
          <AlignLeft size={14} />
        </FormatButton>
        <FormatButton label="Center" active={state("justifyCenter")} onPress={() => exec("justifyCenter")}>
          <AlignCenter size={14} />
        </FormatButton>
        <FormatButton label="Justify" active={state("justifyFull")} onPress={() => exec("justifyFull")}>
          <AlignJustify size={14} />
        </FormatButton>
        <FormatButton label="Align Right" active={state("justifyRight")} onPress={() => exec("justifyRight")}>
          <AlignRight size={14} />
        </FormatButton>
        <span className="mx-1 h-4 w-px bg-line" />
        <FormatButton
          label="Bulleted List"
          active={state("insertUnorderedList")}
          onPress={() => exec("insertUnorderedList")}
        >
          <List size={14} />
        </FormatButton>
        <FormatButton
          label="Numbered List"
          active={state("insertOrderedList")}
          onPress={() => exec("insertOrderedList")}
        >
          <ListOrdered size={14} />
        </FormatButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
        {/* biome-ignore lint/a11y/useSemanticElements: a rich text editor needs contentEditable */}
        <div
          ref={editor}
          role="textbox"
          aria-multiline
          aria-label="Document"
          tabIndex={0}
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          className="min-h-full px-8 py-6 font-[Helvetica,Arial,sans-serif] text-[13px] leading-[1.55] outline-none [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6"
          onInput={(e) => setDraft(e.currentTarget.innerHTML)}
          onPaste={(e) => {
            // Pasted markup goes through the sanitizer before it reaches the document.
            const html = e.clipboardData.getData("text/html");
            if (!html) return;
            e.preventDefault();
            document.execCommand("insertHTML", false, sanitizeHtml(html));
          }}
        />
      </div>
    </div>
  );
}

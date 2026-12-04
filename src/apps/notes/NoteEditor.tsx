import { useEffect, useRef, useState } from "react";

/*
 * Notes stores a note as plain text, one block per line, with Markdown-like prefixes for formatting:
 * "# " heading, "## " subheading, "- [ ] " / "- [x] " checklist item, "- " bullet, "1. " numbered item.
 * The editor shows each line as its own auto-growing field without the prefix, like Notes' formatted text.
 */

export type BlockKind = "body" | "heading" | "subheading" | "check" | "done" | "bullet" | "number";

const PREFIX: Record<BlockKind, string> = {
  body: "",
  heading: "# ",
  subheading: "## ",
  check: "- [ ] ",
  done: "- [x] ",
  bullet: "- ",
  number: "1. ",
};

export function parseBlock(line: string): { kind: BlockKind; text: string } {
  if (line.startsWith("- [ ] ")) return { kind: "check", text: line.slice(6) };
  if (line.startsWith("- [x] ")) return { kind: "done", text: line.slice(6) };
  if (line.startsWith("## ")) return { kind: "subheading", text: line.slice(3) };
  if (line.startsWith("# ")) return { kind: "heading", text: line.slice(2) };
  if (line.startsWith("- ")) return { kind: "bullet", text: line.slice(2) };
  const numbered = /^\d+\. /.exec(line);
  if (numbered) return { kind: "number", text: line.slice(numbered[0].length) };
  return { kind: "body", text: line };
}

export const formatBlock = (kind: BlockKind, text: string) => PREFIX[kind] + text;

/** Lists carry on to the next line when Return is pressed; an empty list item ends the list. */
const CONTINUES: Partial<Record<BlockKind, BlockKind>> = {
  check: "check",
  done: "check",
  bullet: "bullet",
  number: "number",
};

const STYLE: Record<BlockKind, string> = {
  body: "text-[14px]",
  heading: "text-[19px] font-bold",
  subheading: "text-[16px] font-semibold",
  check: "text-[14px]",
  done: "text-[14px] text-muted line-through",
  bullet: "text-[14px]",
  number: "text-[14px]",
};

interface Props {
  lines: string[];
  onChange: (lines: string[]) => void;
  /** Index of the line the format controls act on. */
  onFocusLine: (index: number) => void;
  focusRequest: { line: number; at: number } | null;
}

export function NoteEditor({ lines, onChange, onFocusLine, focusRequest }: Props) {
  const refs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const pending = useRef<{ line: number; at: number } | null>(null);
  const handled = useRef(focusRequest);
  const [, rerender] = useState(0);

  // Move the caret after splitting, merging or arrowing between lines, or when the parent asks.
  useEffect(() => {
    const want = pending.current ?? (focusRequest !== handled.current ? focusRequest : null);
    handled.current = focusRequest;
    if (!want) return;
    const el = refs.current[want.line];
    if (!el) return;
    el.focus();
    const at = Math.min(want.at, el.value.length);
    el.setSelectionRange(at, at);
    pending.current = null;
  });

  const blocks = (lines.length ? lines : [""]).map(parseBlock);
  let counter = 0;

  const set = (index: number, line: string) =>
    onChange(blocks.map((b, i) => (i === index ? line : formatBlock(b.kind, b.text))));

  return (
    <div className="flex flex-col gap-0.5">
      {blocks.map((block, i) => {
        counter = block.kind === "number" ? counter + 1 : 0;
        const marker =
          block.kind === "check" || block.kind === "done" ? (
            <input
              type="checkbox"
              aria-label="Done"
              checked={block.kind === "done"}
              className="mt-[5px] size-4 shrink-0 cursor-pointer rounded-full"
              onChange={(e) => set(i, formatBlock(e.target.checked ? "done" : "check", block.text))}
            />
          ) : block.kind === "bullet" ? (
            <span className="w-4 shrink-0 text-center">•</span>
          ) : block.kind === "number" ? (
            <span className="w-5 shrink-0 text-right tabular-nums">{counter}.</span>
          ) : null;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: blocks are lines; their position is their identity
          <div key={i} className="flex items-start gap-2">
            {marker}
            <textarea
              ref={(el) => {
                refs.current[i] = el;
              }}
              rows={1}
              aria-label={`Line ${i + 1}`}
              className={`min-w-0 flex-1 resize-none bg-transparent leading-relaxed outline-none [field-sizing:content] placeholder:text-muted ${STYLE[block.kind]}`}
              placeholder={blocks.length === 1 && i === 0 ? "Start typing…" : undefined}
              value={block.text}
              onFocus={() => onFocusLine(i)}
              onChange={(e) => set(i, formatBlock(block.kind, e.target.value.replace(/\n/g, " ")))}
              onKeyDown={(e) => {
                const el = e.currentTarget;
                const at = el.selectionStart;
                const all = blocks.map((b) => formatBlock(b.kind, b.text));
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  const next = CONTINUES[block.kind];
                  // Return on an empty list item turns it back into body text.
                  if (next && !block.text) return set(i, "");
                  const head = formatBlock(block.kind, block.text.slice(0, at));
                  const tail = formatBlock(next ?? "body", block.text.slice(el.selectionEnd));
                  pending.current = { line: i + 1, at: 0 };
                  onChange([...all.slice(0, i), head, tail, ...all.slice(i + 1)]);
                } else if (e.key === "Backspace" && at === 0 && el.selectionEnd === 0) {
                  e.preventDefault();
                  // First strip the formatting, then merge into the line above.
                  if (block.kind !== "body") return set(i, block.text);
                  const prev = blocks[i - 1];
                  if (!prev) return;
                  pending.current = { line: i - 1, at: prev.text.length };
                  onChange([
                    ...all.slice(0, i - 1),
                    formatBlock(prev.kind, prev.text + block.text),
                    ...all.slice(i + 1),
                  ]);
                } else if (e.key === "ArrowUp" && at === 0 && i > 0) {
                  e.preventDefault();
                  pending.current = { line: i - 1, at: blocks[i - 1]?.text.length ?? 0 };
                  rerender((n) => n + 1);
                } else if (e.key === "ArrowDown" && at === block.text.length && i < blocks.length - 1) {
                  e.preventDefault();
                  pending.current = { line: i + 1, at: 0 };
                  rerender((n) => n + 1);
                }
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

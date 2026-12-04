import { useEffect, useState } from "react";
import type { AppProps } from "../os/apps";
import { openPanel, savePanel } from "../os/dialogs";
import { useFs } from "../os/fs";
import { useCommand, useWindows } from "../os/windows";

const TEXT_TYPES = ["text/", "application/json", "image/svg+xml"];

export default function TextEdit({ win }: AppProps) {
  const node = useFs((s) => (win.props.fileId ? s.nodes[win.props.fileId] : undefined));
  // null = not edited, so external changes (Terminal, another window) show through until the user types.
  const [draft, setDraft] = useState<string | null>(null);
  const { update, close, open } = useWindows.getState();
  const text = draft ?? node?.content ?? "";
  const dirty = draft !== null && (node ? draft !== node.content : draft !== "");
  const name = node?.name ?? "Untitled";

  useEffect(() => update(win.id, { dirty, title: dirty ? `${name} — Edited` : name }), [update, win.id, dirty, name]);

  /** NSSavePanel flow; resolves false when the user cancels. */
  const saveAs = async () => {
    const target = await savePanel(win.id, { name: node?.name ?? "Untitled.txt", dirId: node?.parentId ?? undefined });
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

  useCommand(win.id, async (command) => {
    if (command === "save") save();
    if (command === "save-as") saveAs();
    if (command === "save-and-close" && (await save())) close(win.id);
    if (command === "open") {
      const ids = await openPanel(win.id, { types: TEXT_TYPES, multiple: true });
      for (const id of ids ?? []) {
        // An untouched, empty window is reused for the first document, as in TextEdit.
        if (!node && !dirty && id === ids?.[0]) update(win.id, { props: { ...win.props, fileId: id } });
        else open("textedit", { fileId: id });
      }
    }
  });

  return (
    <div className="flex h-full flex-col">
      <textarea
        aria-label="Document"
        spellCheck={false}
        className="flex-1 resize-none bg-surface px-8 py-6 text-[13px] leading-[1.55] outline-none"
        value={text}
        onChange={(e) => setDraft(e.target.value)}
      />
    </div>
  );
}

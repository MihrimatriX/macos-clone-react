import { ChevronLeft, ChevronRight, Maximize2, Minimize2, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { appsForMime } from "../os/apps";
import { children, displayName, type FsNode, fileUrl, formatSize, isText, kindLabel, sizeOf, useFs } from "../os/fs";
import { LOCALE } from "../os/locale";
import { openNode } from "../os/windows";
import { NodeGlyph } from "../ui/FileIcon";
import { isRichDoc, sanitizeHtml } from "../ui/sanitize";

/*
 * Quick Look: Space on a selection in Finder or on the Desktop previews it in a floating glass panel.
 * Arrow keys step through the selection (or the folder, for a single item), Space or Escape closes it,
 * and the toolbar offers "Open with <App>" like the real panel.
 */

interface QuickLookState {
  ids: string[];
  index: number;
  show: (ids: string[], index?: number) => void;
  close: () => void;
  step: (delta: number) => void;
}

export const useQuickLook = create<QuickLookState>()((set) => ({
  ids: [],
  index: 0,
  show: (ids, index = 0) => set({ ids, index }),
  close: () => set({ ids: [] }),
  step: (delta) => set((s) => ({ index: (s.index + delta + s.ids.length) % s.ids.length })),
}));

/** Toggles Quick Look for a selection. A single item steps through its siblings, as Finder does. */
export function toggleQuickLook(selection: string[]) {
  const ql = useQuickLook.getState();
  if (ql.ids.length) return ql.close();
  const [first] = selection;
  if (!first) return;
  if (selection.length > 1) return ql.show(selection);
  const nodes = useFs.getState().nodes;
  const parent = nodes[first]?.parentId;
  const siblings = parent ? children(nodes, parent).filter((n) => !n.name.startsWith(".")) : [];
  const index = siblings.findIndex((n) => n.id === first);
  if (index < 0) ql.show([first]);
  else
    ql.show(
      siblings.map((n) => n.id),
      index,
    );
}

function Body({ node }: { node: FsNode }) {
  const nodes = useFs((s) => s.nodes);
  if (node.mime.startsWith("image/"))
    return <img src={fileUrl(node)} alt={node.name} className="max-h-full max-w-full object-contain" />;
  if (node.mime.startsWith("audio/"))
    return (
      <div className="flex flex-col items-center gap-6">
        <div className="size-36">
          <NodeGlyph node={node} />
        </div>
        {/* biome-ignore lint/a11y/useMediaCaption: user audio files have no captions */}
        <audio src={fileUrl(node)} controls autoPlay className="w-80" />
      </div>
    );
  if (isRichDoc(node.mime, node.content))
    return (
      <div
        className="size-full overflow-auto rounded-[10px] bg-white p-8 text-[13px] text-black"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitised rich text document
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(node.content) }}
      />
    );
  if (isText(node))
    return (
      <pre className="size-full overflow-auto whitespace-pre-wrap rounded-[10px] bg-surface p-5 font-mono text-[12px] leading-relaxed">
        {node.content || " "}
      </pre>
    );
  const count = node.kind === "dir" ? children(nodes, node.id).length : 0;
  return (
    <div className="flex items-center gap-6">
      <div className="size-32 shrink-0">
        <NodeGlyph node={node} />
      </div>
      <div className="flex flex-col gap-1">
        <p className="font-bold text-lg">{displayName(node)}</p>
        <p className="text-muted">{kindLabel(node)}</p>
        <p className="text-muted text-xs">
          {node.kind === "dir" ? `${count} ${count === 1 ? "item" : "items"} · ` : ""}
          {formatSize(sizeOf(nodes, node.id))}
        </p>
        <p className="text-muted text-xs">Modified {new Date(node.modifiedAt).toLocaleString(LOCALE)}</p>
      </div>
    </div>
  );
}

function Panel() {
  const { ids, index, close, step } = useQuickLook();
  const node = useFs((s) => (ids[index] ? s.nodes[ids[index]] : undefined));
  const [full, setFull] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === " " || e.key === "Escape") close();
      else if (e.key === "ArrowRight" || e.key === "ArrowDown") step(1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") step(-1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    // Capture phase, so Finder's own arrow-key selection does not also move.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close, step]);

  if (!node) return null;
  const app = node.kind === "file" && node.mime !== "application/x-app" ? appsForMime(node.mime)[0] : undefined;

  return (
    <motion.div
      role="dialog"
      aria-label={`Quick Look: ${node.name}`}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
      className={`glass-thick fixed z-[2400] flex flex-col overflow-hidden ${
        full
          ? "inset-0 rounded-none"
          : "top-1/2 left-1/2 h-[min(72vh,640px)] w-[min(70vw,820px)] -translate-x-1/2 -translate-y-1/2 rounded-[26px]"
      }`}
    >
      <header className="flex h-11 shrink-0 items-center gap-1 px-3">
        <button type="button" aria-label="Close" className="tool" onClick={close}>
          <X />
        </button>
        <button
          type="button"
          aria-label={full ? "Exit Full Screen" : "Full Screen"}
          className="tool"
          onClick={() => setFull(!full)}
        >
          {full ? <Minimize2 /> : <Maximize2 />}
        </button>
        {ids.length > 1 && (
          <>
            <button type="button" aria-label="Previous" className="tool" onClick={() => step(-1)}>
              <ChevronLeft />
            </button>
            <button type="button" aria-label="Next" className="tool" onClick={() => step(1)}>
              <ChevronRight />
            </button>
          </>
        )}
        <p className="min-w-0 flex-1 truncate text-center font-semibold">
          {displayName(node)}
          {ids.length > 1 && (
            <span className="ml-2 font-normal text-muted text-xs tabular-nums">
              {index + 1} of {ids.length}
            </span>
          )}
        </p>
        {(app || node.kind === "dir" || node.mime === "application/x-app") && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              close();
              openNode(node.id);
            }}
          >
            {node.kind === "dir" ? "Open in Finder" : app ? `Open with ${app.name}` : "Open"}
          </button>
        )}
      </header>
      <div className="grid min-h-0 flex-1 place-items-center p-4 pt-0">
        <Body node={node} />
      </div>
    </motion.div>
  );
}

export function QuickLook() {
  const open = useQuickLook((s) => s.ids.length > 0);
  return open ? <Panel /> : null;
}

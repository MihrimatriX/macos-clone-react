import { type DragEvent, type KeyboardEvent, type MouseEvent, useState } from "react";
import { displayName, type FsNode, formatSize, kindLabel, sizeOf, useFs } from "../../os/fs";
import { cmdHeld } from "../../os/hotkeys";
import { LOCALE } from "../../os/locale";
import { useSystem } from "../../os/system";
import { allowDrop, dropInto, startDrag } from "../../ui/dnd";
import { FileIcon, NodeGlyph, RenameField, TagDots } from "../../ui/FileIcon";
import type { MenuItem } from "../../ui/Menu";

export type SortKey = "name" | "kind" | "date" | "size";
export type ViewMode = "icons" | "list" | "columns" | "gallery";

const byName = (a: FsNode, b: FsNode) => a.name.localeCompare(b.name, undefined, { numeric: true });
export const SORTS: Record<SortKey, (a: FsNode, b: FsNode) => number> = {
  name: byName,
  kind: (a, b) => kindLabel(a).localeCompare(kindLabel(b)) || byName(a, b),
  date: (a, b) => b.modifiedAt - a.modifiedAt,
  size: (a, b) => b.content.length - a.content.length || byName(a, b),
};

interface Props {
  items: FsNode[];
  view: ViewMode;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  selected: string[];
  onSelect: (ids: string[]) => void;
  renaming: string | null;
  onRename: (id: string) => void;
  onRenamed: (id: string, name: string | null) => void;
  onOpen: (id: string) => void;
  onQuickLook: () => void;
  onDropBackground: (e: DragEvent) => void;
  itemMenu: (id: string) => MenuItem[];
  backgroundMenu: MenuItem[];
}

const COLUMNS: [SortKey, string][] = [
  ["name", "Name"],
  ["date", "Date Modified"],
  ["size", "Size"],
  ["kind", "Kind"],
];
const GRID = "grid grid-cols-[minmax(0,1fr)_170px_80px_130px] items-center gap-3 px-3";

const modified = (node: FsNode) =>
  new Date(node.modifiedAt).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" });

export function FileView(props: Props) {
  const { items, view, selected, onSelect, renaming, onOpen, itemMenu } = props;
  const nodes = useFs((s) => s.nodes);
  const openContextMenu = useSystem((s) => s.openContextMenu);
  // Type-select buffer: letters typed within a second of each other build up one prefix.
  const [typed] = useState(() => ({ current: "", at: 0 }));

  const itemProps = (node: FsNode) => ({
    draggable: renaming !== node.id,
    onClick: (e: MouseEvent) => {
      e.stopPropagation();
      const additive = e.shiftKey || cmdHeld(e);
      onSelect(additive ? [...selected.filter((id) => id !== node.id), node.id] : [node.id]);
    },
    onDoubleClick: () => onOpen(node.id),
    onContextMenu: (e: MouseEvent) => {
      e.stopPropagation();
      if (!selected.includes(node.id)) onSelect([node.id]);
      openContextMenu(e, itemMenu(node.id));
    },
    onDragStart: (e: DragEvent) => startDrag(e, selected.includes(node.id) ? selected : [node.id]),
    onDragOver: node.kind === "dir" ? allowDrop : undefined,
    onDrop: node.kind === "dir" ? (e: DragEvent) => dropInto(e, node.id) : undefined,
  });

  /** Finder's keyboard: Return renames, Space previews, ⌘↓ opens, arrows move the selection, typing selects by name. */
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const now = Date.now();
      typed.current = now - typed.at > 1000 ? e.key.toLowerCase() : typed.current + e.key.toLowerCase();
      typed.at = now;
      const hit = items.find((n) => n.name.toLowerCase().startsWith(typed.current));
      if (hit) onSelect([hit.id]);
      return;
    }
    const [first] = selected;
    const last = selected.at(-1);
    const at = items.findIndex((n) => n.id === last);
    const move = (delta: number) => {
      const next = items[Math.min(items.length - 1, Math.max(0, at < 0 ? 0 : at + delta))];
      if (!next) return;
      onSelect(e.shiftKey ? [...selected.filter((id) => id !== next.id), next.id] : [next.id]);
      e.preventDefault();
    };
    // Icon view moves by rows as well as columns, so it needs the grid width.
    const perRow =
      view === "icons" ? Math.max(1, Math.floor(((e.currentTarget as HTMLElement).clientWidth - 32) / 100)) : 1;
    if (e.key === "Enter" && first) props.onRename(first);
    else if (e.key === " ") {
      e.preventDefault();
      props.onQuickLook();
    } else if (e.key === "ArrowDown" && cmdHeld(e)) {
      if (first) onOpen(first);
    } else if (e.key === "ArrowDown") move(perRow);
    else if (e.key === "ArrowUp" && !cmdHeld(e)) move(-perRow);
    else if (e.key === "ArrowRight" && view === "icons") move(1);
    else if (e.key === "ArrowLeft" && view === "icons") move(-1);
  };

  return (
    <div
      role="listbox"
      tabIndex={-1}
      aria-label="Files"
      className="min-h-0 flex-1 overflow-auto outline-none"
      onClick={() => onSelect([])}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => openContextMenu(e, props.backgroundMenu)}
      onDragOver={allowDrop}
      onDrop={props.onDropBackground}
    >
      {items.length === 0 && <p className="mt-20 text-center text-muted">No items</p>}
      {view === "icons" ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(100px,1fr))] content-start justify-items-center gap-y-3 p-4">
          {items.map((node) => (
            <div key={node.id} {...itemProps(node)}>
              <FileIcon
                node={node}
                selected={selected.includes(node.id)}
                renaming={renaming === node.id}
                onRenamed={(name) => props.onRenamed(node.id, name)}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="pb-2">
          <div className={`${GRID} sticky top-0 z-10 h-7 border-line border-b bg-surface text-[11px] text-muted`}>
            {COLUMNS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`truncate text-left ${props.sort === key ? "font-semibold text-fg" : ""}`}
                onClick={() => props.onSort(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {items.map((node) => {
            const isSelected = selected.includes(node.id);
            return (
              <div
                key={node.id}
                className={`${GRID} mx-1.5 h-6 rounded-[5px] ${isSelected ? "bg-accent text-white" : "odd:bg-black/[0.03] dark:odd:bg-white/[0.04]"}`}
                {...itemProps(node)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="size-4 shrink-0">
                    <NodeGlyph node={node} />
                  </span>
                  {renaming === node.id ? (
                    <RenameField
                      name={node.name}
                      onDone={(name) => props.onRenamed(node.id, name)}
                      className="w-full"
                    />
                  ) : (
                    <span className="truncate">{displayName(node)}</span>
                  )}
                  {renaming !== node.id && <TagDots tags={node.tags} />}
                </span>
                <span className={`truncate ${isSelected ? "" : "text-muted"}`}>{modified(node)}</span>
                <span className={`truncate ${isSelected ? "" : "text-muted"}`}>
                  {node.kind === "dir" ? "--" : formatSize(sizeOf(nodes, node.id))}
                </span>
                <span className={`truncate ${isSelected ? "" : "text-muted"}`}>{kindLabel(node)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { ChevronRight } from "lucide-react";
import { type DragEvent, type MouseEvent, useEffect, useRef } from "react";
import {
  children,
  displayName,
  type FsNode,
  fileUrl,
  formatSize,
  HOME,
  isInside,
  isText,
  kindLabel,
  ROOT,
  sizeOf,
  useFs,
} from "../../os/fs";
import { LOCALE } from "../../os/locale";
import { useSystem } from "../../os/system";
import { allowDrop, dropInto, startDrag } from "../../ui/dnd";
import { NodeGlyph, TagDots } from "../../ui/FileIcon";
import type { MenuItem } from "../../ui/Menu";

const when = (t: number) => new Date(t).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" });

/** The preview pane shared by column and gallery views: a large glyph or image with the item's details. */
function Preview({ node, large = false }: { node: FsNode; large?: boolean }) {
  const nodes = useFs((s) => s.nodes);
  const image = node.mime.startsWith("image/");
  return (
    <div className="flex flex-col items-center gap-3 p-4 text-center">
      <div className={large ? "grid h-56 w-full place-items-center" : "grid size-36 place-items-center"}>
        {image ? (
          <img src={fileUrl(node)} alt="" className="max-h-full max-w-full rounded shadow-md" />
        ) : isText(node) && large ? (
          <pre className="h-full w-full max-w-md overflow-hidden whitespace-pre-wrap rounded bg-white p-3 text-left font-mono text-[10px] text-zinc-700 shadow-md dark:bg-zinc-800 dark:text-zinc-200">
            {node.content.slice(0, 1200)}
          </pre>
        ) : (
          <div className="size-28">
            <NodeGlyph node={node} />
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <p className="font-semibold text-[13px]">{displayName(node)}</p>
        <TagDots tags={node.tags} />
      </div>
      <p className="-mt-2 text-muted text-xs">
        {kindLabel(node)} · {formatSize(sizeOf(nodes, node.id))}
      </p>
      <dl className="grid w-full max-w-xs grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-left text-[11px]">
        <dt className="text-right text-muted">Created</dt>
        <dd>{when(node.createdAt)}</dd>
        <dt className="text-right text-muted">Modified</dt>
        <dd>{when(node.modifiedAt)}</dd>
      </dl>
    </div>
  );
}

interface ColumnProps {
  dir: string;
  selected: string[];
  onSelect: (ids: string[]) => void;
  onGo: (id: string) => void;
  onOpen: (id: string) => void;
  itemMenu: (id: string) => MenuItem[];
  backgroundMenu: MenuItem[];
}

/**
 * Column view: one column per folder from Home (or the disk) down to the current folder. Choosing a folder
 * opens it in the next column; choosing a file shows its preview in a last, wider column.
 */
export function ColumnView({ dir, selected, onSelect, onGo, onOpen, itemMenu, backgroundMenu }: ColumnProps) {
  const nodes = useFs((s) => s.nodes);
  const openContextMenu = useSystem((s) => s.openContextMenu);
  const scroller = useRef<HTMLDivElement>(null);
  const base = isInside(nodes, dir, HOME) ? HOME : ROOT;
  const chain: string[] = [];
  for (let cur: string | null = dir; cur; cur = cur === base ? null : (nodes[cur]?.parentId ?? null))
    chain.unshift(cur);
  const picked = selected.length === 1 ? nodes[selected[0] ?? ""] : undefined;
  const preview = picked?.kind === "file" ? picked : undefined;

  // Keep the newest column in view as the path grows.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when the path or preview changes
  useEffect(() => {
    scroller.current?.scrollTo({ left: scroller.current.scrollWidth, behavior: "smooth" });
  }, [dir, preview?.id]);

  const pick = (columnDir: string, node: FsNode, e: MouseEvent) => {
    e.stopPropagation();
    if (node.kind === "dir" && node.mime !== "application/x-app") return onGo(node.id);
    if (columnDir !== dir) onGo(columnDir);
    onSelect([node.id]);
  };

  return (
    <div ref={scroller} className="flex min-h-0 flex-1 overflow-x-auto">
      {chain.map((columnDir, i) => {
        const next = chain[i + 1];
        const items = children(nodes, columnDir).filter((n) => !n.name.startsWith("."));
        return (
          <div
            key={columnDir}
            role="listbox"
            aria-label={nodes[columnDir]?.name || "Macintosh HD"}
            tabIndex={-1}
            className="w-56 shrink-0 overflow-y-auto border-line border-r py-1 outline-none"
            onClick={() => columnDir === dir && onSelect([])}
            onKeyDown={() => undefined}
            onContextMenu={(e) => {
              if (columnDir !== dir) onGo(columnDir);
              openContextMenu(e, backgroundMenu);
            }}
            onDragOver={allowDrop}
            onDrop={(e: DragEvent) => dropInto(e, columnDir)}
          >
            {items.length === 0 && <p className="mt-6 text-center text-muted text-xs">No items</p>}
            {items.map((node) => {
              const isOpen = node.id === next;
              const isSelected = columnDir === dir && selected.includes(node.id);
              return (
                <div
                  key={node.id}
                  role="option"
                  tabIndex={-1}
                  aria-selected={isOpen || isSelected}
                  draggable
                  className={`mx-1.5 flex h-6 items-center gap-1.5 rounded-[5px] px-1.5 text-[12px] ${
                    isSelected || (isOpen && i === chain.length - 2)
                      ? "bg-accent text-white"
                      : isOpen
                        ? "bg-selected"
                        : ""
                  }`}
                  onClick={(e) => pick(columnDir, node, e)}
                  onDoubleClick={() => onOpen(node.id)}
                  onKeyDown={() => undefined}
                  onContextMenu={(e) => {
                    e.stopPropagation();
                    if (columnDir !== dir) onGo(columnDir);
                    onSelect([node.id]);
                    openContextMenu(e, itemMenu(node.id));
                  }}
                  onDragStart={(e) => startDrag(e, [node.id])}
                  onDragOver={node.kind === "dir" ? allowDrop : undefined}
                  onDrop={node.kind === "dir" ? (e) => dropInto(e, node.id) : undefined}
                >
                  <span className="size-4 shrink-0">
                    <NodeGlyph node={node} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{displayName(node)}</span>
                  <TagDots tags={node.tags} />
                  {node.kind === "dir" && <ChevronRight size={12} className="shrink-0 opacity-60" />}
                </div>
              );
            })}
          </div>
        );
      })}
      {preview && (
        <div className="w-72 shrink-0 overflow-y-auto">
          <Preview node={preview} />
        </div>
      )}
    </div>
  );
}

interface GalleryProps {
  items: FsNode[];
  selected: string[];
  onSelect: (ids: string[]) => void;
  onOpen: (id: string) => void;
  itemMenu: (id: string) => MenuItem[];
}

/** Gallery view: a large preview of the selection above a filmstrip of every item; arrow keys step through. */
export function GalleryView({ items, selected, onSelect, onOpen, itemMenu }: GalleryProps) {
  const openContextMenu = useSystem((s) => s.openContextMenu);
  const current = items.find((n) => n.id === selected[0]) ?? items[0];
  const index = current ? items.indexOf(current) : -1;
  const strip = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: follow the selection
  useEffect(() => {
    strip.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [current?.id]);

  if (!current) return <p className="mt-20 flex-1 text-center text-muted">No items</p>;
  return (
    <div
      role="listbox"
      tabIndex={-1}
      aria-label="Gallery"
      className="flex min-h-0 flex-1 flex-col outline-none"
      onKeyDown={(e) => {
        const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        const next = items[index + step];
        if (step && next) {
          e.preventDefault();
          onSelect([next.id]);
        }
      }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto" onDoubleClick={() => onOpen(current.id)}>
        <Preview node={current} large />
      </div>
      <div ref={strip} className="flex h-20 shrink-0 gap-1.5 overflow-x-auto border-line border-t px-3 py-2">
        {items.map((node) => (
          <button
            key={node.id}
            type="button"
            aria-label={node.name}
            aria-pressed={node.id === current.id}
            className={`size-16 shrink-0 rounded-[8px] p-1.5 ${node.id === current.id ? "bg-selected ring-2 ring-accent" : "hover:bg-hover"}`}
            onClick={() => onSelect([node.id])}
            onDoubleClick={() => onOpen(node.id)}
            onContextMenu={(e) => {
              onSelect([node.id]);
              openContextMenu(e, itemMenu(node.id));
            }}
          >
            <NodeGlyph node={node} />
          </button>
        ))}
      </div>
    </div>
  );
}

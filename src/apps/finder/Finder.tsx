import { AppWindow, CircleArrowDown, Clock, FileText, House, Image, Monitor, Music, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { type AppProps, appsForMime } from "../../os/apps";
import { confirm } from "../../os/dialogs";
import {
  duplicateNodes,
  newFolder as makeFolder,
  pasteInto,
  renameNode,
  trashNodes,
  useClipboard,
} from "../../os/fileops";
import {
  APPLICATIONS,
  children,
  type FsNode,
  findChild,
  HOME,
  isInside,
  type Nodes,
  TAGS,
  TRASH,
  useFs,
} from "../../os/fs";
import { useSystem } from "../../os/system";
import { openNode, useCommand, useWindows } from "../../os/windows";
import { toggleQuickLook } from "../../shell/QuickLook";
import { attempt, dropInto } from "../../ui/dnd";
import type { MenuItem } from "../../ui/Menu";
import { Sidebar } from "../../ui/Sidebar";
import { FileView, SORTS, type SortKey, type ViewMode } from "./FileView";
import { PathBar, Toolbar } from "./Toolbar";
import { ColumnView, GalleryView } from "./Views";

const FAVORITES = [
  { name: "Applications", icon: <AppWindow /> },
  { name: "Desktop", icon: <Monitor /> },
  { name: "Documents", icon: <FileText /> },
  { name: "Downloads", icon: <CircleArrowDown /> },
  { name: "Pictures", icon: <Image /> },
  { name: "Music", icon: <Music /> },
  { name: "Home", icon: <House /> },
];

/** Sidebar places that are searches rather than folders. */
const RECENTS = "recents";
const tagPlace = (tag: string) => `tag:${tag}`;
const isVirtual = (id: string) => id === RECENTS || id.startsWith("tag:");

/** What a virtual place lists: recently modified files, or everything with a tag. */
function virtualItems(nodes: Nodes, id: string): FsNode[] {
  const visible = Object.values(nodes).filter((n) => n.parentId !== TRASH && !isInside(nodes, n.id, TRASH));
  if (id === RECENTS)
    return visible
      .filter((n) => n.kind === "file" && n.mime !== "application/x-app" && isInside(nodes, n.id, HOME))
      .sort((a, b) => b.modifiedAt - a.modifiedAt)
      .slice(0, 40);
  const tag = id.slice(4);
  return visible.filter((n) => n.tags?.includes(tag));
}

/** Resolves a sidebar / Go-menu name to a folder id. */
function placeId(nodes: Nodes, name: string) {
  if (name === "Recents") return RECENTS;
  if (name === "Home") return HOME;
  if (name === "Trash") return TRASH;
  if (name === "Applications") return APPLICATIONS;
  return findChild(nodes, HOME, name)?.id ?? HOME;
}

export default function Finder({ win }: AppProps) {
  const [history, setHistory] = useState({ stack: [win.props.dirId ?? HOME], index: 0 });
  const [view, setView] = useState<ViewMode>("icons");
  const [sort, setSort] = useState<SortKey>("name");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const nodes = useFs((s) => s.nodes);
  const fs = useFs.getState();
  const { open, update } = useWindows.getState();
  const dir = history.stack[history.index] ?? HOME;
  const virtual = isVirtual(dir);
  const title =
    dir === RECENTS ? "Recents" : virtual ? dir.slice(4) : dir === HOME ? "Home" : (nodes[dir]?.name ?? "Finder");
  const needle = query.toLowerCase();
  const items = (
    query
      ? Object.values(nodes).filter(
          (n) =>
            n.id !== dir &&
            (virtual ? isInside(nodes, n.id, HOME) : isInside(nodes, n.id, dir)) &&
            n.name.toLowerCase().includes(needle),
        )
      : virtual
        ? virtualItems(nodes, dir)
        : children(nodes, dir).filter((n) => !n.name.startsWith("."))
  ).sort(dir === RECENTS && !query ? () => 0 : SORTS[sort]);
  // Column view needs a real folder; searches and virtual places fall back to a list.
  const shownView = view === "columns" && (virtual || query) ? "list" : view;

  useEffect(() => update(win.id, { title }), [update, win.id, title]);

  const go = (id: string) => {
    if (id === dir || (!isVirtual(id) && nodes[id]?.kind !== "dir")) return;
    setHistory({ stack: [...history.stack.slice(0, history.index + 1), id], index: history.index + 1 });
    setSelected([]);
    setQuery("");
  };
  const step = (delta: number) => {
    const index = history.index + delta;
    if (index >= 0 && index < history.stack.length) setHistory({ ...history, index });
  };
  const openItem = (id: string) => (nodes[id]?.kind === "dir" ? go(id) : openNode(id));
  const newFolder = () => {
    if (isVirtual(dir)) return;
    const id = makeFolder(dir);
    if (!id) return;
    setSelected([id]);
    setRenaming(id);
  };
  const duplicate = () => setSelected(duplicateNodes(selected));
  const trashSelected = async () => {
    if (dir !== TRASH) {
      trashNodes(selected);
      setSelected([]);
      return;
    }
    const sure = await confirm(
      win.id,
      `Are you sure you want to delete ${selected.length === 1 ? `“${nodes[selected[0] ?? ""]?.name}”` : `these ${selected.length} items`}?`,
      "This item will be deleted immediately. You can’t undo this action.",
      "Delete",
      true,
    );
    if (!sure) return;
    for (const id of selected) attempt(() => fs.remove(id));
    setSelected([]);
  };
  const emptyTrash = async () => {
    const count = children(useFs.getState().nodes, TRASH).length;
    if (!count) return;
    const sure = await confirm(
      win.id,
      `Are you sure you want to permanently erase the ${count === 1 ? "item" : `${count} items`} in the Trash?`,
      "You can’t undo this action.",
      "Empty Trash",
      true,
    );
    if (sure) fs.emptyTrash();
  };
  const paste = (move: boolean) => {
    if (dir === TRASH || virtual) return;
    const ids = pasteInto(dir, move);
    if (ids.length) setSelected(ids);
  };
  /** The Open With submenu: every capable app, the default one first and marked. */
  const openWith = (id: string): MenuItem[] => {
    const node = nodes[id];
    if (!node || node.kind === "dir" || node.mime === "application/x-app") return [];
    const apps = appsForMime(node.mime);
    if (!apps.length) return [];
    return [
      {
        label: "Open With",
        items: apps.map((app, i) => ({
          label: i === 0 ? `${app.name} (default)` : app.name,
          onSelect: () => openNode(id, app.id),
        })),
      },
    ];
  };

  const commands: Record<string, () => void> = {
    "new-folder": newFolder,
    open: () => selected.forEach(openItem),
    "get-info": () => open("info", { fileId: selected[0] ?? dir }),
    rename: () => setRenaming(selected[0] ?? null),
    duplicate,
    trash: trashSelected,
    "empty-trash": emptyTrash,
    "quick-look": () => toggleQuickLook(selected),
    copy: () => selected.length && useClipboard.set(selected),
    paste: () => paste(false),
    "move-here": () => paste(true),
    "select-all": () => setSelected(items.map((n) => n.id)),
    "view-icons": () => setView("icons"),
    "view-list": () => setView("list"),
    "view-columns": () => setView("columns"),
    "view-gallery": () => setView("gallery"),
    back: () => step(-1),
    forward: () => step(1),
    up: () => go(nodes[dir]?.parentId ?? dir),
  };
  useCommand(win.id, (command) => {
    if (command.startsWith("sort-")) setSort(command.slice(5) as SortKey);
    else if (command.startsWith("go:")) go(placeId(nodes, command.slice(3)));
    else commands[command]?.();
  });

  const itemMenu = (id: string): MenuItem[] =>
    nodes[id]?.parentId === TRASH
      ? [
          { label: "Put Back", onSelect: () => fs.restore(id) },
          { label: "Delete Immediately…", onSelect: trashSelected },
        ]
      : [
          { label: "Open", onSelect: () => openItem(id) },
          ...openWith(id),
          "sep",
          { label: "Move to Trash", onSelect: trashSelected },
          "sep",
          { label: "Get Info", onSelect: () => open("info", { fileId: id }) },
          { label: "Rename", onSelect: () => setRenaming(id) },
          { label: "Duplicate", onSelect: duplicate },
          { label: `Quick Look`, onSelect: () => toggleQuickLook(selected.includes(id) ? selected : [id]) },
          "sep",
          { label: "Copy", onSelect: () => useClipboard.set(selected.includes(id) ? selected : [id]) },
          "sep",
          { label: "Tags", items: tagItems(selected.includes(id) ? selected : [id]) },
        ];
  /** Tags submenu: each colour toggles on every selected item; checked when all of them have it. */
  const tagItems = (ids: string[]): MenuItem[] =>
    Object.keys(TAGS).map((tag) => {
      const all = ids.every((i) => nodes[i]?.tags?.includes(tag));
      return {
        label: tag,
        checked: all,
        onSelect: () => {
          for (const i of ids) {
            const tags = nodes[i]?.tags ?? [];
            fs.setTags(i, all ? tags.filter((t) => t !== tag) : [...new Set([...tags, tag])]);
          }
        },
      };
    });
  const clipboard = useClipboard.get().ids.filter((id) => nodes[id]);
  const backgroundMenu: MenuItem[] = [
    { label: "New Folder", onSelect: newFolder, disabled: dir === TRASH || virtual },
    "sep",
    { label: "Get Info", onSelect: () => open("info", { fileId: dir }) },
    {
      label: clipboard.length > 1 ? `Paste ${clipboard.length} Items` : "Paste Item",
      disabled: !clipboard.length || dir === TRASH,
      onSelect: () => paste(false),
    },
    "sep",
    { label: "as Icons", checked: view === "icons", onSelect: () => setView("icons") },
    { label: "as List", checked: view === "list", onSelect: () => setView("list") },
    { label: "as Columns", checked: view === "columns", onSelect: () => setView("columns") },
    { label: "as Gallery", checked: view === "gallery", onSelect: () => setView("gallery") },
    ...(dir === TRASH ? ["sep" as const, { label: "Empty Trash", onSelect: emptyTrash }] : []),
  ];

  const sidebar = [
    {
      title: "Favorites",
      items: [
        { id: RECENTS, label: "Recents", icon: <Clock /> },
        ...FAVORITES.map((f) => ({ id: placeId(nodes, f.name), label: f.name, icon: f.icon })),
      ],
    },
    { title: "Locations", items: [{ id: TRASH, label: "Trash", icon: <Trash2 /> }] },
    {
      title: "Tags",
      items: Object.entries(TAGS).map(([tag, color]) => ({
        id: tagPlace(tag),
        label: tag,
        icon: <span className="mx-[3px] size-2.5 shrink-0 rounded-full" style={{ background: color }} />,
      })),
    },
  ];

  return (
    <div className="flex h-full">
      <Sidebar
        sections={sidebar}
        active={dir}
        onSelect={go}
        onDrop={(id, e) => dropInto(e, id)}
        onContextMenu={(id, e) =>
          id === TRASH && useSystem.getState().openContextMenu(e, [{ label: "Empty Trash", onSelect: emptyTrash }])
        }
      />
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        <Toolbar
          dir={dir}
          title={title}
          canBack={history.index > 0}
          canForward={history.index < history.stack.length - 1}
          onStep={step}
          view={view}
          onView={setView}
          query={query}
          onQuery={setQuery}
          onEmptyTrash={emptyTrash}
        />
        {shownView === "columns" ? (
          <ColumnView
            dir={dir}
            selected={selected}
            onSelect={setSelected}
            onGo={go}
            onOpen={openItem}
            itemMenu={itemMenu}
            backgroundMenu={backgroundMenu}
          />
        ) : shownView === "gallery" ? (
          <GalleryView items={items} selected={selected} onSelect={setSelected} onOpen={openItem} itemMenu={itemMenu} />
        ) : (
          <FileView
            items={items}
            view={shownView}
            sort={sort}
            onSort={setSort}
            selected={selected}
            onSelect={setSelected}
            renaming={renaming}
            onRename={setRenaming}
            onRenamed={(id, name) => {
              setRenaming(null);
              if (name) renameNode(id, name);
            }}
            onQuickLook={() => toggleQuickLook(selected)}
            onOpen={openItem}
            onDropBackground={(e) => !virtual && dropInto(e, dir)}
            itemMenu={itemMenu}
            backgroundMenu={backgroundMenu}
          />
        )}
        <PathBar dir={dir} count={items.length} onGo={go} />
      </div>
    </div>
  );
}

import {
  AppWindow,
  ChevronLeft,
  ChevronRight,
  CircleArrowDown,
  FileText,
  FolderPlus,
  House,
  Monitor,
  Search,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { confirm, matchesType, type OpenOptions, type SaveOptions, type SaveTarget } from "../os/dialogs";
import {
  APPLICATIONS,
  DESKTOP,
  displayName,
  type FsNode,
  findChild,
  HOME,
  isInside,
  type Nodes,
  prettyPath,
  uniqueName,
  useFs,
} from "../os/fs";
import { LOCALE } from "../os/locale";
import { NodeGlyph } from "./FileIcon";

const modified = (node: FsNode) => new Date(node.modifiedAt).toLocaleDateString(LOCALE, { dateStyle: "medium" });

function places(nodes: Nodes, withApps: boolean) {
  const named = (name: string) => findChild(nodes, HOME, name)?.id;
  const list: { id: string | undefined; label: string; icon: ReactNode }[] = [
    { id: DESKTOP, label: "Desktop", icon: <Monitor /> },
    { id: named("Documents"), label: "Documents", icon: <FileText /> },
    { id: named("Downloads"), label: "Downloads", icon: <CircleArrowDown /> },
    { id: HOME, label: "Home", icon: <House /> },
  ];
  if (withApps) list.unshift({ id: APPLICATIONS, label: "Applications", icon: <AppWindow /> });
  return list.filter((p): p is { id: string; label: string; icon: ReactNode } => !!p.id);
}

/** The folder and its ancestors, innermost first, for the path pop-up. */
function ancestry(nodes: Nodes, id: string) {
  const chain: string[] = [];
  for (let cur: string | null = id; cur; cur = nodes[cur]?.parentId ?? null) chain.push(cur);
  return chain;
}

interface BrowserProps {
  dir: string;
  onDir: (id: string) => void;
  selected: string[];
  onSelect: (ids: string[]) => void;
  /** Whether a file row can be selected (open panels filter by type). */
  selectable: (node: FsNode) => boolean;
  onChoose: (node: FsNode) => void;
  multiple?: boolean;
  withApps: boolean;
}

/** The shared Finder-like browser in both panels: sidebar, path pop-up, search and a sortable list. */
function Browser({ dir, onDir, selected, onSelect, selectable, onChoose, multiple, withApps }: BrowserProps) {
  const nodes = useFs((s) => s.nodes);
  const [history, setHistory] = useState<{ back: string[]; forward: string[] }>({ back: [], forward: [] });
  const [query, setQuery] = useState("");
  const go = (id: string) => {
    if (id === dir) return;
    setHistory({ back: [...history.back, dir], forward: [] });
    setQuery("");
    onSelect([]);
    onDir(id);
  };
  const step = (delta: -1 | 1) => {
    const from = delta < 0 ? history.back : history.forward;
    const to = from.at(-1);
    if (!to) return;
    setHistory(
      delta < 0
        ? { back: history.back.slice(0, -1), forward: [...history.forward, dir] }
        : { back: [...history.back, dir], forward: history.forward.slice(0, -1) },
    );
    onSelect([]);
    onDir(to);
  };

  const needle = query.toLowerCase();
  const items = Object.values(nodes)
    .filter((n) =>
      query
        ? n.id !== dir && isInside(nodes, n.id, dir) && n.name.toLowerCase().includes(needle)
        : n.parentId === dir && !n.name.startsWith("."),
    )
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "dir" ? -1 : 1) || a.name.localeCompare(b.name));

  return (
    <div className="flex h-[300px] min-h-0 overflow-hidden rounded-[14px] bg-surface shadow-[inset_0_0_0_0.5px_var(--line)]">
      <nav className="flex w-36 shrink-0 flex-col gap-px border-line border-r p-1.5 text-[12px]">
        <h3 className="px-2 pt-1 pb-0.5 font-semibold text-[10px] text-muted">Favorites</h3>
        {places(nodes, withApps).map((p) => (
          <button
            key={p.id}
            type="button"
            className={`flex h-6 items-center gap-1.5 rounded-[7px] px-2 text-left [&>svg]:size-3.5 [&>svg]:text-accent ${
              dir === p.id ? "bg-selected" : "hover:bg-hover"
            }`}
            onClick={() => go(p.id)}
          >
            {p.icon}
            <span className="truncate">{p.label}</span>
          </button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-9 shrink-0 items-center gap-1.5 border-line border-b px-2">
          <button
            type="button"
            aria-label="Back"
            className="tool h-6"
            disabled={!history.back.length}
            onClick={() => step(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Forward"
            className="tool h-6"
            disabled={!history.forward.length}
            onClick={() => step(1)}
          >
            <ChevronRight />
          </button>
          <select
            aria-label="Folder"
            className="popup min-w-0 max-w-56 flex-1"
            value={dir}
            onChange={(e) => go(e.target.value)}
          >
            {ancestry(nodes, dir).map((id) => (
              <option key={id} value={id}>
                {id === HOME ? "Home" : nodes[id]?.name || "Macintosh HD"}
              </option>
            ))}
          </select>
          <label className="search-field ml-auto h-6 w-36">
            <Search size={12} className="shrink-0" />
            <input aria-label="Search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        <div className="grid h-6 shrink-0 grid-cols-[minmax(0,1fr)_110px] items-center gap-2 border-line border-b px-3 text-[10px] text-muted">
          <span>Name</span>
          <span>Date Modified</span>
        </div>
        <div
          role="listbox"
          aria-label="Files"
          aria-multiselectable={multiple}
          className="min-h-0 flex-1 overflow-y-auto py-1"
        >
          {items.length === 0 && <p className="mt-10 text-center text-muted text-xs">No items</p>}
          {items.map((node) => {
            const enabled = node.kind === "dir" || selectable(node);
            const isSelected = selected.includes(node.id);
            return (
              <div
                key={node.id}
                role="option"
                tabIndex={-1}
                aria-selected={isSelected}
                aria-disabled={!enabled}
                className={`mx-1.5 grid h-6 grid-cols-[minmax(0,1fr)_110px] items-center gap-2 rounded-[5px] px-1.5 text-[12px] ${
                  isSelected ? "bg-accent text-white" : enabled ? "" : "opacity-40"
                }`}
                onClick={(e) => {
                  if (!enabled && node.kind !== "dir") return;
                  if (multiple && (e.metaKey || e.ctrlKey || e.shiftKey))
                    onSelect(isSelected ? selected.filter((id) => id !== node.id) : [...selected, node.id]);
                  else onSelect([node.id]);
                }}
                onDoubleClick={() => {
                  if (node.kind === "dir" && node.mime !== "application/x-app") go(node.id);
                  else if (enabled) onChoose(node);
                }}
                onKeyDown={(e) => e.key === "Enter" && enabled && onChoose(node)}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="size-4 shrink-0">
                    <NodeGlyph node={node} />
                  </span>
                  <span className="truncate">{displayName(node)}</span>
                </span>
                <span className={`truncate ${isSelected ? "" : "text-muted"}`}>{modified(node)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function newFolderIn(dir: string) {
  const fs = useFs.getState();
  return fs.create(dir, uniqueName(fs.nodes, dir, "untitled folder"), "dir");
}

export function OpenPanel({ options, onDone }: { options: OpenOptions; onDone: (ids: string[] | null) => void }) {
  const nodes = useFs((s) => s.nodes);
  const [dir, setDir] = useState(options.dirId ?? findChild(nodes, HOME, "Documents")?.id ?? HOME);
  const [selected, setSelected] = useState<string[]>([]);
  const selectable = (node: FsNode) =>
    options.folders
      ? node.kind === "dir"
      : node.kind === "file" && (!options.types || matchesType(node.mime, options.types));
  const chosen = selected.filter((id) => {
    const node = nodes[id];
    return node && selectable(node);
  });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (chosen.length) onDone(chosen);
        else if (options.folders) onDone([dir]);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onDone(null);
        }
      }}
    >
      <Browser
        dir={dir}
        onDir={setDir}
        selected={selected}
        onSelect={setSelected}
        selectable={selectable}
        onChoose={(node) => onDone([node.id])}
        multiple={options.multiple}
        withApps
      />
      <div className="flex items-center gap-2">
        <button type="button" className="btn gap-1" onClick={() => setSelected([newFolderIn(dir)])}>
          <FolderPlus size={13} /> New Folder
        </button>
        <span className="ml-auto" />
        <button type="button" className="btn" onClick={() => onDone(null)}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={!chosen.length && !options.folders}>
          {options.prompt ?? "Open"}
        </button>
      </div>
    </form>
  );
}

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot) : "";
};

export function SavePanel({
  winId,
  options,
  onDone,
}: {
  winId: string | null;
  options: SaveOptions;
  onDone: (target: SaveTarget | null) => void;
}) {
  const nodes = useFs((s) => s.nodes);
  const [dir, setDir] = useState(options.dirId ?? findChild(nodes, HOME, "Documents")?.id ?? HOME);
  const [name, setName] = useState(options.name);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");

  const submit = async (typed = name) => {
    let finalName = typed.trim();
    // Like "Hide extension": a name typed without one keeps the document's extension.
    if (finalName && !extensionOf(finalName)) finalName += extensionOf(options.name);
    if (!finalName || finalName.includes("/") || finalName.startsWith(".")) {
      setError("The name is not valid. Try a name without “/” that does not start with a dot.");
      return;
    }
    const existing = findChild(useFs.getState().nodes, dir, finalName);
    if (existing?.kind === "dir") {
      setError(`A folder named “${finalName}” already exists here.`);
      return;
    }
    if (existing) {
      const replace = await confirm(
        winId,
        `“${finalName}” already exists. Do you want to replace it?`,
        `A file with the same name already exists in “${prettyPath(nodes, dir)}”. Replacing it will overwrite its current contents.`,
        "Replace",
        true,
      );
      if (!replace) return;
    }
    onDone({ parentId: dir, name: finalName, replaces: existing?.id });
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onDone(null);
        }
      }}
    >
      <label className="flex items-center justify-center gap-2">
        <span className="whitespace-nowrap text-right">Save As:</span>
        <input
          name="name"
          // biome-ignore lint/a11y/noAutofocus: the panel exists to collect this name
          autoFocus
          onFocus={(e) => {
            // Select the base name only, as NSSavePanel does.
            const ext = extensionOf(e.target.value).length;
            e.target.setSelectionRange(0, e.target.value.length - ext);
          }}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          className="field w-64"
        />
      </label>
      <Browser
        dir={dir}
        onDir={setDir}
        selected={selected}
        onSelect={(ids) => {
          setSelected(ids);
          const picked = ids[0] ? nodes[ids[0]] : undefined;
          if (picked?.kind === "file") setName(picked.name);
        }}
        selectable={(node) => node.kind === "file"}
        onChoose={(node) => {
          setName(node.name);
          submit(node.name);
        }}
        withApps={false}
      />
      {error && <p className="text-[11px] text-red-500">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn gap-1"
          onClick={() => {
            const id = newFolderIn(dir);
            setDir(id);
          }}
        >
          <FolderPlus size={13} /> New Folder
        </button>
        <span className="ml-auto" />
        <button type="button" className="btn" onClick={() => onDone(null)}>
          Cancel
        </button>
        <button type="submit" className="btn-primary">
          {options.prompt ?? "Save"}
        </button>
      </div>
    </form>
  );
}

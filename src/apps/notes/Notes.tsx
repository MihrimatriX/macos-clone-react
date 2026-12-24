import { CircleCheck, Folder, Inbox, List, Pin, Plus, Search, SquarePen, Type } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AppProps } from "../../os/apps";
import { LOCALE } from "../../os/locale";
import { useSystem } from "../../os/system";
import { useCommand } from "../../os/windows";
import { Sidebar } from "../../ui/Sidebar";
import { type BlockKind, formatBlock, NoteEditor, parseBlock } from "./NoteEditor";
import { NoteList } from "./NoteList";
import { useNotes } from "./store";

const ALL = "*";

export default function Notes({ win }: AppProps) {
  const folders = useNotes((s) => s.folders);
  const notes = useNotes((s) => s.notes);
  const { add, edit, togglePin, remove, addFolder } = useNotes.getState();
  const [folder, setFolder] = useState(ALL);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [line, setLine] = useState(0);
  const [focusRequest, setFocusRequest] = useState<{ line: number; at: number } | null>(null);
  const formatButton = useRef<HTMLButtonElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const [focusTitle, setFocusTitle] = useState(0);
  // A new note starts with the caret in its title, as in Notes.
  useEffect(() => {
    if (focusTitle) titleField.current?.focus();
  }, [focusTitle]);

  const inFolder = notes.filter((n) => folder === ALL || n.folder === folder);
  const visible = inFolder
    .filter((n) => n.body.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.modifiedAt - a.modifiedAt);
  const selected = notes.find((n) => n.id === selectedId) ?? visible[0];
  const [title = "", ...rest] = selected?.body.split("\n") ?? [];

  const newNote = () => {
    setQuery("");
    setSelectedId(add(folder === ALL ? (folders[0] ?? "Notes") : folder));
    setFocusTitle((n) => n + 1);
  };
  const deleteNote = () => {
    if (!selected) return;
    remove(selected.id);
    setSelectedId(visible.find((n) => n.id !== selected.id)?.id ?? null);
  };

  /** Applies a block format to the line with the caret; choosing the format it already has turns it off. */
  const format = (kind: BlockKind) => {
    if (!selected) return;
    const lines = rest.length ? [...rest] : [""];
    const current = parseBlock(lines[line] ?? "");
    const toggled = current.kind === kind || (kind === "check" && current.kind === "done") ? "body" : kind;
    lines[line] = formatBlock(toggled, current.text);
    edit(selected.id, [title, ...lines].join("\n"));
    setFocusRequest({ line, at: current.text.length });
  };

  const formatMenu = () => {
    const r = formatButton.current?.getBoundingClientRect();
    if (!r) return;
    const kind = parseBlock(rest[line] ?? "").kind;
    const item = (label: string, k: BlockKind, shortcut?: string) => ({
      label,
      shortcut,
      checked: kind === k,
      onSelect: () => format(k),
    });
    useSystem
      .getState()
      .openContextMenu({ clientX: r.left, clientY: r.bottom + 4, preventDefault: () => undefined }, [
        item("Heading", "heading", "⇧⌘H"),
        item("Subheading", "subheading", "⇧⌘J"),
        item("Body", "body", "⇧⌘B"),
        "sep",
        item("Bulleted List", "bullet", "⇧⌘7"),
        item("Numbered List", "number", "⇧⌘9"),
        item("Checklist", "check", "⇧⌘L"),
      ]);
  };

  useCommand(win.id, (command) => {
    if (command.startsWith("format:")) format(command.slice(7) as BlockKind);
    if (command === "new-note") newNote();
    if (command === "new-folder") setNewFolder("");
    if (command === "pin" && selected) togglePin(selected.id);
    if (command === "delete") deleteNote();
  });

  const count = (name: string) => notes.filter((n) => name === ALL || n.folder === name).length;
  const sections = [
    {
      title: "On My Mac",
      items: [ALL, ...folders].map((f) => ({
        id: f,
        label: f === ALL ? "All Notes" : f,
        icon: f === ALL ? <Inbox className="text-amber-500!" /> : <Folder className="text-amber-500!" />,
        badge: count(f),
      })),
    },
  ];
  const footer =
    newFolder === null ? (
      <button
        type="button"
        className="flex items-center gap-1.5 px-2 py-1 text-muted hover:text-fg"
        onClick={() => setNewFolder("")}
      >
        <Plus size={15} /> New Folder
      </button>
    ) : (
      <input
        // biome-ignore lint/a11y/noAutofocus: shown only after clicking New Folder
        autoFocus
        aria-label="Folder name"
        placeholder="Folder name"
        className="field w-full"
        value={newFolder}
        onChange={(e) => setNewFolder(e.target.value)}
        onBlur={() => setNewFolder(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && newFolder.trim()) addFolder(newFolder.trim());
          if (e.key === "Enter" || e.key === "Escape") setNewFolder(null);
        }}
      />
    );

  return (
    <div className="flex h-full">
      <Sidebar sections={sections} active={folder} onSelect={setFolder} footer={footer} />
      <NoteList
        title={folder === ALL ? "All Notes" : folder}
        notes={visible}
        selectedId={selected?.id}
        onSelect={setSelectedId}
        onDelete={deleteNote}
      />
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        <div className="titlebar toolbar">
          <div className="flex-1" />
          <button
            type="button"
            ref={formatButton}
            aria-label="Format"
            className="tool"
            disabled={!selected}
            onClick={formatMenu}
          >
            <Type />
          </button>
          <button
            type="button"
            aria-label="Checklist"
            className="tool"
            disabled={!selected}
            onClick={() => format("check")}
          >
            <CircleCheck />
          </button>
          <button
            type="button"
            aria-label="Bulleted list"
            className="tool"
            disabled={!selected}
            onClick={() => format("bullet")}
          >
            <List />
          </button>
          <button
            type="button"
            aria-label="Pin note"
            className="tool"
            disabled={!selected}
            onClick={() => selected && togglePin(selected.id)}
          >
            <Pin className={selected?.pinned ? "fill-current text-amber-500" : ""} />
          </button>
          <button type="button" aria-label="New note" className="tool" onClick={newNote}>
            <SquarePen />
          </button>
          <label className="search-field w-44">
            <Search size={14} className="shrink-0" />
            <input
              aria-label="Search notes"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        {selected ? (
          <div className="flex min-h-0 flex-1 flex-col px-8 pb-6">
            <p className="pb-3 text-center text-muted text-xs">
              {new Date(selected.modifiedAt).toLocaleString(LOCALE, { dateStyle: "long", timeStyle: "short" })}
            </p>
            <input
              ref={titleField}
              aria-label="Note title"
              placeholder="Title"
              className="bg-transparent font-bold text-[22px] outline-none placeholder:text-muted"
              value={title}
              onChange={(e) => edit(selected.id, [e.target.value, ...rest].join("\n"))}
              onKeyDown={(e) => e.key === "Enter" && setFocusRequest({ line: 0, at: 0 })}
            />
            <section className="mt-2 min-h-0 flex-1 overflow-y-auto" aria-label="Note">
              <NoteEditor
                key={selected.id}
                lines={rest}
                onChange={(lines) => edit(selected.id, [title, ...lines].join("\n"))}
                onFocusLine={setLine}
                focusRequest={focusRequest}
              />
            </section>
          </div>
        ) : (
          <p className="grid flex-1 place-items-center text-muted">No Note Selected</p>
        )}
      </div>
    </div>
  );
}

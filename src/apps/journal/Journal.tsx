import { Bookmark, ChartNoAxesColumn, ImagePlus, NotebookPen, Plus, Search, Trash2, X } from "lucide-react";
import { useState } from "react";
import type { AppProps } from "../../os/apps";
import { confirm, openPanel } from "../../os/dialogs";
import { fileUrl, useFs } from "../../os/fs";
import { LOCALE } from "../../os/locale";
import { useSystem } from "../../os/system";
import { useCommand } from "../../os/windows";
import { Sidebar } from "../../ui/Sidebar";
import { BOOK_COLORS, type Entry, type Mood, streak, useJournal, wordCount } from "./store";

const MOODS: Record<Mood, { emoji: string; label: string }> = {
  great: { emoji: "🤩", label: "Great" },
  good: { emoji: "🙂", label: "Good" },
  okay: { emoji: "😐", label: "Okay" },
  low: { emoji: "🙁", label: "Low" },
  rough: { emoji: "😣", label: "Rough" },
};

const PROMPTS = [
  "What made you smile today?",
  "Describe a sound you heard this morning.",
  "What would you like to remember about this week?",
  "Who helped you recently, and how?",
  "What are you looking forward to?",
];

function Photos({ ids, onRemove }: { ids: string[]; onRemove?: (id: string) => void }) {
  const nodes = useFs((s) => s.nodes);
  const found = ids.map((id) => nodes[id]).filter((n) => n !== undefined);
  if (!found.length) return null;
  return (
    <div className={`grid gap-1 overflow-hidden rounded-[14px] ${found.length > 1 ? "grid-cols-2" : ""}`}>
      {found.map((node) => (
        <div key={node.id} className="group/photo relative">
          <img src={fileUrl(node)} alt={node.name} className="h-44 w-full object-cover" draggable={false} />
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove ${node.name}`}
              className="absolute top-2 right-2 rounded-full bg-black/50 p-1 text-white opacity-0 group-hover/photo:opacity-100 focus-visible:opacity-100"
              onClick={() => onRemove(node.id)}
            >
              <X size={12} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function Editor({ entry, winId, onDone }: { entry: Entry; winId: string; onDone: () => void }) {
  const patch = useJournal((s) => s.patch);
  const addPhotos = async () => {
    const ids = await openPanel(winId, { types: ["image/"], multiple: true, prompt: "Add" });
    if (ids) patch(entry.id, { photos: [...new Set([...entry.photos, ...ids])] });
  };
  return (
    <div className="mx-auto flex h-full w-full max-w-[620px] flex-col gap-3 px-8 pb-6">
      <Photos ids={entry.photos} onRemove={(id) => patch(entry.id, { photos: entry.photos.filter((p) => p !== id) })} />
      <input
        // biome-ignore lint/a11y/noAutofocus: opening an entry is a request to write
        autoFocus
        aria-label="Title"
        placeholder="Title"
        className="bg-transparent font-bold text-[24px] outline-none placeholder:text-muted"
        value={entry.title}
        onChange={(e) => patch(entry.id, { title: e.target.value })}
      />
      <textarea
        aria-label="Entry"
        placeholder="Start writing…"
        className="min-h-40 flex-1 resize-none bg-transparent text-[15px] leading-relaxed outline-none placeholder:text-muted"
        value={entry.body}
        onChange={(e) => patch(entry.id, { body: e.target.value })}
      />
      <div className="flex items-center gap-1.5">
        {(Object.keys(MOODS) as Mood[]).map((mood) => (
          <button
            key={mood}
            type="button"
            aria-label={MOODS[mood].label}
            aria-pressed={entry.mood === mood}
            title={MOODS[mood].label}
            className={`grid size-9 place-items-center rounded-full text-[19px] ${entry.mood === mood ? "bg-selected ring-2 ring-accent" : "opacity-70 hover:bg-hover"}`}
            onClick={() => patch(entry.id, { mood: entry.mood === mood ? null : mood })}
          >
            {MOODS[mood].emoji}
          </button>
        ))}
        <button type="button" className="btn ml-auto gap-1.5" onClick={addPhotos}>
          <ImagePlus size={14} /> Add Photos
        </button>
        <button type="button" className="btn-primary" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

function Insights({ entries }: { entries: Entry[] }) {
  const days = new Set(entries.map((e) => new Date(e.at).toDateString()));
  const today = new Date();
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const total = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const stats: [string, string | number][] = [
    ["Current streak", `${streak(entries.map((e) => e.at))} days`],
    ["Entries this year", entries.filter((e) => new Date(e.at).getFullYear() === today.getFullYear()).length],
    ["Words written", wordCount(entries).toLocaleString(LOCALE)],
    ["Days journaled", days.size],
  ];
  return (
    <div className="mx-auto w-full max-w-[620px] px-8 pb-8">
      <div className="grid grid-cols-2 gap-3">
        {stats.map(([label, value]) => (
          <div key={label} className="group-box p-4">
            <p className="text-muted text-xs">{label}</p>
            <p className="font-bold text-[26px]">{value}</p>
          </div>
        ))}
      </div>
      <h2 className="pt-6 pb-2 font-semibold text-[15px]">
        {today.toLocaleDateString(LOCALE, { month: "long", year: "numeric" })}
      </h2>
      <div className="group-box grid grid-cols-7 gap-1.5 p-4 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: weekday initials repeat
          <span key={i} className="font-semibold text-[10px] text-muted">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: blank cells
          <span key={`b${i}`} />
        ))}
        {Array.from({ length: total }, (_, i) => i + 1).map((day) => {
          const written = days.has(new Date(today.getFullYear(), today.getMonth(), day).toDateString());
          return (
            <span
              key={day}
              className={`mx-auto grid size-8 place-items-center rounded-full ${written ? "bg-[#7d6bff] font-semibold text-white" : day === today.getDate() ? "ring-1 ring-[#7d6bff]" : ""}`}
            >
              {day}
            </span>
          );
        })}
      </div>
    </div>
  );
}

const ALL = "all";
const SAVED = "saved";
const INSIGHTS = "insights";

export default function Journal({ win }: AppProps) {
  const { journals, entries, add, patch, remove } = useJournal();
  const [place, setPlace] = useState(ALL);
  const [editing, setEditing] = useState<string | null>(() => {
    // Spotlight's New Journal Entry opens the app on the entry it just made.
    const [latest] = entries;
    return latest && !latest.body && Date.now() - latest.at < 3000 ? latest.id : null;
  });
  const [query, setQuery] = useState("");
  const openContextMenu = useSystem((s) => s.openContextMenu);

  const inBook = journals.some((j) => j.id === place);
  const shown = entries
    .filter((e) => (place === SAVED ? e.bookmarked : inBook ? e.journal === place : true))
    .filter((e) => `${e.title} ${e.body}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.at - a.at);
  const entry = entries.find((e) => e.id === editing);

  const create = (title = "") => {
    if (place === INSIGHTS || place === SAVED) setPlace(ALL);
    setEditing(add({ title, ...(inBook ? { journal: place } : {}) }));
  };
  /** Leaving an entry that was never written in throws it away. */
  const done = () => {
    if (entry && !entry.title.trim() && !entry.body.trim() && !entry.photos.length) remove(entry.id);
    setEditing(null);
  };
  const erase = async (e: Entry) => {
    if (await confirm(win.id, "Delete this entry?", "You can’t undo this action.", "Delete", true)) {
      setEditing(null);
      remove(e.id);
    }
  };
  const addBook = () => {
    const id = crypto.randomUUID();
    const color = BOOK_COLORS[journals.length % BOOK_COLORS.length] ?? "#7d6bff";
    useJournal.setState((s) => ({
      journals: [...s.journals, { id, name: `New Journal ${s.journals.length}`, color }],
    }));
    setPlace(id);
  };

  useCommand(win.id, (command) => {
    if (command === "new") create();
    if (command === "new-journal") addBook();
    if (command === "insights") setPlace(INSIGHTS);
    if (command === "bookmark" && entry) patch(entry.id, { bookmarked: !entry.bookmarked });
    if (command === "delete" && entry) erase(entry);
  });

  const book = journals.find((j) => j.id === place);
  const prompt = PROMPTS[new Date().getDate() % PROMPTS.length] ?? "";
  const titles: Record<string, string> = { [ALL]: "All Entries", [SAVED]: "Bookmarked", [INSIGHTS]: "Insights" };

  return (
    <div className="flex h-full">
      <Sidebar
        active={place}
        onSelect={(id) => {
          done();
          setPlace(id);
        }}
        sections={[
          {
            items: [
              { id: INSIGHTS, label: "Insights", icon: <ChartNoAxesColumn /> },
              { id: ALL, label: "All Entries", icon: <NotebookPen />, badge: entries.length },
              { id: SAVED, label: "Bookmarked", icon: <Bookmark /> },
            ],
          },
          {
            title: "Journals",
            items: journals.map((j) => ({
              id: j.id,
              label: j.name,
              icon: (
                <span
                  className="mx-px h-4 w-3 shrink-0 rounded-[3px] border-white/40 border-l-2"
                  style={{ background: j.color }}
                />
              ),
              badge: entries.filter((e) => e.journal === j.id).length || undefined,
            })),
          },
        ]}
        footer={
          <button type="button" className="flex items-center gap-1.5 px-2 text-muted" onClick={addBook}>
            <Plus size={14} /> New Journal
          </button>
        }
      />
      <main className="flex min-w-0 flex-1 flex-col bg-surface">
        <div className="titlebar toolbar">
          {book && !entry ? (
            <input
              aria-label="Journal name"
              className="w-44 bg-transparent font-bold text-[15px] outline-none"
              value={book.name}
              onChange={(e) =>
                useJournal.setState((s) => ({
                  journals: s.journals.map((j) => (j.id === book.id ? { ...j, name: e.target.value } : j)),
                }))
              }
            />
          ) : (
            <h1 className="truncate font-bold text-[15px]">
              {entry
                ? new Date(entry.at).toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" })
                : titles[place]}
            </h1>
          )}
          <span className="flex-1" />
          {entry ? (
            <span className="pill">
              <button
                type="button"
                aria-label="Bookmark"
                aria-pressed={entry.bookmarked}
                className="tool"
                onClick={() => patch(entry.id, { bookmarked: !entry.bookmarked })}
              >
                <Bookmark fill={entry.bookmarked ? "currentColor" : "none"} />
              </button>
              <button type="button" aria-label="Delete entry" className="tool" onClick={() => erase(entry)}>
                <Trash2 />
              </button>
            </span>
          ) : (
            <>
              <button type="button" aria-label="New Entry" className="tool" onClick={() => create()}>
                <Plus />
              </button>
              <label className="search-field w-44">
                <Search size={14} className="shrink-0" />
                <input
                  aria-label="Search entries"
                  placeholder="Search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {entry ? (
            <Editor key={entry.id} entry={entry} winId={win.id} onDone={done} />
          ) : place === INSIGHTS ? (
            <Insights entries={entries} />
          ) : (
            <div className="mx-auto flex w-full max-w-[620px] flex-col gap-4 px-8 pb-8">
              {!query && place !== SAVED && (
                <button
                  type="button"
                  className="rounded-[20px] bg-gradient-to-br from-[#7d6bff] to-[#ff6b8b] p-4 text-left text-white"
                  onClick={() => create(prompt)}
                >
                  <span className="block text-xs opacity-80">Reflect</span>
                  <span className="font-semibold text-[17px]">{prompt}</span>
                </button>
              )}
              {shown.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="group-box flex flex-col gap-2 p-4 text-left"
                  onClick={() => setEditing(e.id)}
                  onContextMenu={(event) =>
                    openContextMenu(event, [
                      {
                        label: e.bookmarked ? "Remove Bookmark" : "Bookmark",
                        onSelect: () => patch(e.id, { bookmarked: !e.bookmarked }),
                      },
                      {
                        label: "Move to",
                        items: journals.map((j) => ({
                          label: j.name,
                          checked: j.id === e.journal,
                          onSelect: () => patch(e.id, { journal: j.id }),
                        })),
                      },
                      "sep",
                      { label: "Delete Entry…", onSelect: () => erase(e) },
                    ])
                  }
                >
                  <Photos ids={e.photos} />
                  {e.title && <b className="font-semibold text-[17px]">{e.title}</b>}
                  {e.body && <span className="line-clamp-4 whitespace-pre-wrap text-[14px]">{e.body}</span>}
                  <span className="flex items-center gap-2 border-line border-t pt-2 text-muted text-xs">
                    {new Date(e.at).toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" })}
                    {e.mood && <span title={MOODS[e.mood].label}>{MOODS[e.mood].emoji}</span>}
                    {e.bookmarked && <Bookmark size={12} fill="currentColor" className="ml-auto text-[#7d6bff]" />}
                  </span>
                </button>
              ))}
              {!shown.length && <p className="pt-10 text-center text-muted">No Entries</p>}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

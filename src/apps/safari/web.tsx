import { useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export const START = "about:start";
export const HISTORY = "about:history";

interface Bookmark {
  title: string;
  url: string;
}

export interface Visit {
  url: string;
  at: number;
}

/** Pages visited outside Private Browsing, newest first; Safari keeps a year, this keeps the last 500. */
export const useHistory = create<{ visits: Visit[]; readingList: Bookmark[] }>()(
  persist(() => ({ visits: [] as Visit[], readingList: [] as Bookmark[] }), { name: "safari-history" }),
);

export function recordVisit(url: string) {
  if (url.startsWith("about:")) return;
  useHistory.setState((s) => ({ visits: [{ url, at: Date.now() }, ...s.visits].slice(0, 500) }));
}

/** Most visited sites, for the start page's Frequently Visited row. */
export function frequent(visits: Visit[], limit = 8) {
  const counts = new Map<string, { url: string; count: number }>();
  for (const v of visits) {
    const host = hostOf(v.url);
    const entry = counts.get(host) ?? { url: v.url, count: 0 };
    counts.set(host, { ...entry, count: entry.count + 1 });
  }
  return [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, limit)
    .map(([host, { url }]) => ({ title: host.replace(/^www\./, ""), url }));
}

export const useBookmarks = create<{ bookmarks: Bookmark[] }>()(
  persist(
    () => ({
      bookmarks: [
        { title: "Wikipedia", url: "https://en.wikipedia.org" },
        { title: "Example", url: "https://example.com" },
        { title: "OpenStreetMap", url: "https://www.openstreetmap.org/export/embed.html?bbox=28.95,41.0,29.05,41.06" },
      ],
    }),
    { name: "safari-bookmarks" },
  ),
);

/** Address bar input → URL. Plain words search Wikipedia, which (unlike most search engines) allows framing. */
export function toUrl(input: string) {
  const text = input.trim();
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text)) return `https://${text}`;
  return `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(text)}`;
}

export function hostOf(url: string) {
  if (url === START) return "Start Page";
  if (url === HISTORY) return "History";
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** Stable tile colour per site, since favicons cannot be fetched cross-origin without a proxy. */
const tileColor = (text: string) => `hsl(${[...text].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360} 62% 52%)`;

/** Favorites grid shown for new tabs. */
function Tiles({ title, items, onOpen }: { title: string; items: Bookmark[]; onOpen: (url: string) => void }) {
  if (!items.length) return null;
  return (
    <section className="mb-10">
      <h2 className="mb-5 font-bold text-xl">{title}</h2>
      <div className="grid grid-cols-[repeat(auto-fill,88px)] gap-x-4 gap-y-6">
        {items.map((b) => (
          <button key={b.url} type="button" className="flex flex-col items-center gap-2" onClick={() => onOpen(b.url)}>
            <span
              className="grid size-16 place-items-center rounded-[14px] font-bold text-2xl text-white shadow-[0_2px_8px_rgb(0_0_0/0.15)]"
              style={{ background: tileColor(b.title) }}
            >
              {b.title[0]?.toUpperCase()}
            </span>
            <span className="w-full truncate text-center text-xs">{b.title}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function StartPage({ onOpen, private: privately }: { onOpen: (url: string) => void; private?: boolean }) {
  const bookmarks = useBookmarks((s) => s.bookmarks);
  const visits = useHistory((s) => s.visits);
  const readingList = useHistory((s) => s.readingList);
  return (
    <div className="flex flex-1 flex-col items-center overflow-y-auto bg-gradient-to-b from-hover to-surface pt-16">
      <div className="w-full max-w-2xl px-8">
        {privately && (
          <p className="mb-8 rounded-[12px] bg-zinc-800 p-4 text-[13px] text-white/85">
            <b className="text-white">Private Browsing is on.</b> Safari will not remember the pages you visit, your
            search history or your AutoFill information after you close this window.
          </p>
        )}
        <Tiles title="Favorites" items={bookmarks} onOpen={onOpen} />
        {!privately && <Tiles title="Frequently Visited" items={frequent(visits)} onOpen={onOpen} />}
        <Tiles title="Reading List" items={readingList} onOpen={onOpen} />
      </div>
    </div>
  );
}

const day = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

/** History, grouped by day and searchable, as Safari shows it in a tab. */
export function HistoryPage({ onOpen }: { onOpen: (url: string) => void }) {
  const visits = useHistory((s) => s.visits);
  const [query, setQuery] = useState("");
  const shown = visits.filter((v) => v.url.toLowerCase().includes(query.toLowerCase()));
  const groups = new Map<string, Visit[]>();
  for (const v of shown) groups.set(day(v.at), [...(groups.get(day(v.at)) ?? []), v]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between border-line border-b px-6 py-3">
        <h2 className="font-bold text-lg">History</h2>
        <input
          type="search"
          aria-label="Search History"
          placeholder="Search History"
          className="h-7 w-56 rounded-[7px] bg-hover px-2.5 text-[13px] outline-none"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2 text-[13px]">
        {groups.size === 0 && <p className="mt-16 text-center text-muted">No history</p>}
        {[...groups].map(([label, list]) => (
          <section key={label} className="mb-3">
            <h3 className="sticky top-0 bg-surface py-1.5 font-semibold text-muted text-xs">{label}</h3>
            {list.map((v) => (
              <div
                key={`${v.at}-${v.url}`}
                className="group flex h-7 items-center gap-3 rounded-[6px] px-2 hover:bg-hover"
              >
                <span className="w-16 shrink-0 text-muted text-xs tabular-nums">
                  {new Date(v.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                </span>
                <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => onOpen(v.url)}>
                  <span className="font-medium">{hostOf(v.url)}</span> <span className="text-muted">{v.url}</span>
                </button>
                <button
                  type="button"
                  aria-label="Remove from History"
                  className="invisible text-muted text-xs hover:text-fg group-hover:visible"
                  onClick={() => useHistory.setState((s) => ({ visits: s.visits.filter((x) => x !== v) }))}
                >
                  Remove
                </button>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

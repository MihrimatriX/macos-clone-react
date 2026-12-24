import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Glasses,
  PanelLeft,
  Plus,
  RotateCw,
  Search,
  Star,
  X,
} from "lucide-react";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import type { AppProps } from "../../os/apps";
import { confirm } from "../../os/dialogs";
import { useSystem } from "../../os/system";
import { useCommand, useWindows } from "../../os/windows";
import { HISTORY, HistoryPage, hostOf, recordVisit, START, StartPage, toUrl, useBookmarks, useHistory } from "./web";

interface Tab {
  id: string;
  history: string[];
  index: number;
  /** Bumped to remount the iframe on reload. */
  reload: number;
}

const newTab = (url?: string): Tab => ({
  id: crypto.randomUUID(),
  history: url ? [START, toUrl(url)] : [START],
  index: url ? 1 : 0,
  reload: 0,
});

export default function Safari({ win }: AppProps) {
  const [tabs, setTabs] = useState<Tab[]>(() => [newTab(win.props.url)]);
  const [activeId, setActiveId] = useState(() => tabs[0]?.id ?? "");
  const bookmarks = useBookmarks((s) => s.bookmarks);
  const tab = tabs.find((t) => t.id === activeId) ?? tabs[0] ?? newTab();
  const url = tab.history[tab.index] ?? START;
  const update = useWindows((s) => s.update);
  const privately = win.props.private === true;
  const readingList = useHistory((s) => s.readingList);
  const [sidebar, setSidebar] = useState<"bookmarks" | "reading" | null>(null);
  const closed = useRef<Tab[]>([]);
  const openContextMenu = useSystem((s) => s.openContextMenu);

  useEffect(
    () => update(win.id, { title: privately ? `${hostOf(url)} — Private` : hostOf(url) }),
    [update, win.id, url, privately],
  );

  const patch = (change: (t: Tab) => Partial<Tab>) =>
    setTabs((all) => all.map((t) => (t.id === tab.id ? { ...t, ...change(t) } : t)));
  const navigate = (to: string) => {
    if (!privately) recordVisit(to);
    patch((t) => ({ history: [...t.history.slice(0, t.index + 1), to], index: t.index + 1 }));
  };
  const step = (delta: number) =>
    patch((t) => ({ index: Math.min(t.history.length - 1, Math.max(0, t.index + delta)) }));
  const openTab = () => {
    const created = newTab();
    setTabs((all) => [...all, created]);
    setActiveId(created.id);
  };
  const closeTab = (id: string) => {
    const gone = tabs.find((t) => t.id === id);
    if (gone) closed.current.push(gone);
    const rest = tabs.filter((t) => t.id !== id);
    if (rest.length === 0) return useWindows.getState().close(win.id);
    setTabs(rest);
    if (id === tab.id) setActiveId(rest[rest.length - 1]?.id ?? "");
  };
  const bookmark = () => {
    if (url.startsWith("about:") || bookmarks.some((b) => b.url === url)) return;
    useBookmarks.setState({ bookmarks: [...bookmarks, { title: hostOf(url), url }] });
  };
  const addToReadingList = () => {
    if (url.startsWith("about:") || readingList.some((b) => b.url === url)) return;
    useHistory.setState({ readingList: [{ title: hostOf(url), url }, ...readingList] });
  };
  const reopenTab = () => {
    const tabBack = closed.current.pop();
    if (!tabBack) return;
    setTabs((all) => [...all, tabBack]);
    setActiveId(tabBack.id);
  };
  const stepTab = (delta: number) => {
    const at = tabs.findIndex((t) => t.id === tab.id);
    setActiveId(tabs[(at + delta + tabs.length) % tabs.length]?.id ?? tab.id);
  };
  const clearHistory = async () => {
    const ok = await confirm(
      win.id,
      "Clear all history?",
      "Clearing removes every page from your history and the start page's Frequently Visited sites.",
      "Clear History",
      true,
    );
    if (ok) useHistory.setState({ visits: [] });
  };
  const listMenu = (e: MouseEvent, item: { url: string }, list: "bookmarks" | "reading") =>
    openContextMenu(e, [
      { label: "Open in New Tab", onSelect: () => openTabAt(item.url) },
      "sep",
      {
        label: "Delete",
        onSelect: () =>
          list === "bookmarks"
            ? useBookmarks.setState({ bookmarks: bookmarks.filter((b) => b.url !== item.url) })
            : useHistory.setState({ readingList: readingList.filter((b) => b.url !== item.url) }),
      },
    ]);
  const openTabAt = (to: string) => {
    if (!privately) recordVisit(to);
    const created = { ...newTab(), history: [START, to], index: 1 };
    setTabs((all) => [...all, created]);
    setActiveId(created.id);
  };

  useCommand(win.id, (command) => {
    if (command === "new-tab") openTab();
    if (command === "close-tab") closeTab(tab.id);
    if (command === "reload") patch((t) => ({ reload: t.reload + 1 }));
    if (command === "bookmark") bookmark();
    if (command === "reading-list") addToReadingList();
    if (command === "reopen-tab") reopenTab();
    if (command === "next-tab") stepTab(1);
    if (command === "previous-tab") stepTab(-1);
    if (command === "history") navigate(HISTORY);
    if (command === "clear-history") clearHistory();
    if (command === "sidebar") setSidebar((v) => (v ? null : "bookmarks"));
    if (command === "reading-sidebar") setSidebar((v) => (v === "reading" ? null : "reading"));
    if (command === "home") navigate(START);
    if (command === "new-private") useWindows.getState().open("safari", { private: true });
    if (command === "back") step(-1);
    if (command === "forward") step(1);
  });

  const saved = bookmarks.some((b) => b.url === url);
  return (
    <div className={`flex h-full ${sidebar ? "" : "bg-surface"}`}>
      {sidebar && (
        <aside className="titlebar sidebar m-2 flex w-60 shrink-0 flex-col rounded-[18px] pt-[44px]">
          <div className="mx-3 mb-2 grid grid-cols-2 rounded-[7px] bg-hover p-0.5 text-[12px]">
            {(["bookmarks", "reading"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={sidebar === id}
                className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-[5px] py-0.5 text-[11px] ${sidebar === id ? "bg-surface shadow-[var(--control-shadow)]" : ""}`}
                onClick={() => setSidebar(id)}
              >
                {id === "bookmarks" ? <BookOpen size={12} /> : <Glasses size={12} />}
                {id === "bookmarks" ? "Bookmarks" : "Reading List"}
              </button>
            ))}
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-2 text-[13px]">
            {(sidebar === "bookmarks" ? bookmarks : readingList).map((b) => (
              <li key={b.url}>
                <button
                  type="button"
                  className="flex w-full flex-col rounded-[6px] px-2 py-1 text-left hover:bg-hover"
                  onClick={() => navigate(b.url)}
                  onContextMenu={(e) => listMenu(e, b, sidebar)}
                >
                  <span className="truncate font-medium">{b.title}</span>
                  <span className="truncate text-[11px] text-muted">{b.url}</span>
                </button>
              </li>
            ))}
            {sidebar === "reading" && readingList.length === 0 && (
              <p className="mt-8 px-3 text-center text-muted text-xs">
                Add pages with Bookmarks → Add to Reading List (⇧⌘D) to read them later.
              </p>
            )}
          </ul>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        <form
          className={`titlebar toolbar gap-1 ${sidebar ? "pl-3" : "pl-[84px]"} ${privately ? "bg-zinc-800! text-white" : ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(new FormData(e.currentTarget).get("address"));
            if (value.trim()) navigate(toUrl(value));
            (document.activeElement as HTMLElement | null)?.blur();
          }}
        >
          <button
            type="button"
            aria-label="Show Sidebar"
            aria-pressed={sidebar !== null}
            className="tool"
            onClick={() => setSidebar((v) => (v ? null : "bookmarks"))}
          >
            <PanelLeft />
          </button>
          <button type="button" aria-label="Back" className="tool" disabled={tab.index === 0} onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Forward"
            className="tool"
            disabled={tab.index === tab.history.length - 1}
            onClick={() => step(1)}
          >
            <ChevronRight />
          </button>
          <div className="relative mx-auto flex w-full max-w-xl items-center">
            <Search size={13} className="pointer-events-none absolute left-2.5 text-muted" />
            <input
              key={`${tab.id}-${tab.index}`}
              name="address"
              aria-label="Address"
              placeholder={privately ? "Private Browsing" : "Search or enter website name"}
              defaultValue={url.startsWith("about:") ? "" : url}
              className={`peer h-7 w-full rounded-[8px] px-8 text-center outline-none focus:bg-surface focus:text-left focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_45%,transparent)] ${
                privately ? "bg-white/15 placeholder:text-white/60 focus:text-fg" : "bg-hover placeholder:text-muted"
              }`}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              aria-label="Reload"
              className="absolute right-1 grid size-6 place-items-center rounded text-muted hover:text-fg"
              onClick={() => patch((t) => ({ reload: t.reload + 1 }))}
            >
              <RotateCw size={13} />
            </button>
          </div>
          <button
            type="button"
            aria-label="Add to Reading List"
            className="tool"
            disabled={url.startsWith("about:")}
            onClick={addToReadingList}
          >
            <Glasses />
          </button>
          <button
            type="button"
            aria-label="Add bookmark"
            className="tool"
            disabled={url.startsWith("about:")}
            onClick={bookmark}
          >
            <Star className={saved ? "fill-current text-amber-400" : ""} />
          </button>
          <button type="button" aria-label="New tab" className="tool" onClick={openTab}>
            <Plus />
          </button>
        </form>
        {tabs.length > 1 && (
          <div className="flex h-7 shrink-0 gap-px border-line border-y bg-black/[0.04] p-0.5 dark:bg-black/20">
            {tabs.map((t) => (
              <div
                key={t.id}
                className={`group relative flex min-w-0 flex-1 items-center justify-center rounded-[5px] px-6 text-xs ${
                  t.id === tab.id ? "bg-surface shadow-[var(--control-shadow)]" : "text-muted hover:bg-hover"
                }`}
              >
                <button
                  type="button"
                  aria-label="Close tab"
                  className="absolute left-1.5 hidden rounded p-0.5 hover:bg-hover group-hover:block"
                  onClick={() => closeTab(t.id)}
                >
                  <X size={11} />
                </button>
                <button type="button" className="min-w-0 truncate" onClick={() => setActiveId(t.id)}>
                  {hostOf(t.history[t.index] ?? START)}
                </button>
              </div>
            ))}
          </div>
        )}
        <nav aria-label="Bookmarks" className="flex h-6 shrink-0 items-center gap-4 border-line border-b px-4 text-xs">
          {bookmarks.map((b) => (
            <button
              key={b.url}
              type="button"
              className="truncate text-muted hover:text-fg"
              onClick={() => navigate(b.url)}
              onContextMenu={(e) => listMenu(e, b, "bookmarks")}
            >
              {b.title}
            </button>
          ))}
        </nav>
        {url === START ? (
          <StartPage onOpen={navigate} private={privately} />
        ) : url === HISTORY ? (
          <HistoryPage onOpen={navigate} />
        ) : (
          <>
            <p className="flex shrink-0 items-center justify-center gap-2 bg-hover py-1 text-[11px] text-muted">
              Many sites refuse to load inside other pages.
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 font-medium text-accent hover:underline"
              >
                Open in New Tab <ExternalLink size={11} />
              </a>
            </p>
            <iframe
              key={`${tab.id}-${tab.index}-${tab.reload}`}
              title={hostOf(url)}
              src={url}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              className="min-h-0 flex-1 bg-white"
            />
          </>
        )}
      </div>
    </div>
  );
}

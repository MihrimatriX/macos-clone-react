import { ChevronLeft, Compass, Download, Search, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { APPS, type AppDef, type AppProps, isInstalled } from "../../os/apps";
import { confirm } from "../../os/dialogs";
import { APPLICATIONS, useFs } from "../../os/fs";
import { notify } from "../../os/notify";
import { useSettings } from "../../os/settings";
import { useCommand, useWindows } from "../../os/windows";
import { AppIcon } from "../../ui/AppIcon";

type Tab = "discover" | "updates";
const INSTALL_MS = 2200;

/** Installing adds the app to /Applications, the Dock and Launchpad; deleting takes it back out. */
function install(app: AppDef) {
  const { installed, set } = useSettings.getState();
  if (installed.includes(app.id)) return;
  set({ installed: [...installed, app.id] });
  const fs = useFs.getState();
  if (!Object.values(fs.nodes).some((n) => n.parentId === APPLICATIONS && n.content === app.id))
    fs.create(APPLICATIONS, `${app.name}.app`, "file", app.id);
  notify("appstore", `${app.name} is installed`, "Open it from Launchpad or the Dock.");
}

function uninstall(app: AppDef) {
  const { installed, set } = useSettings.getState();
  for (const w of useWindows.getState().wins.filter((x) => x.appId === app.id)) useWindows.getState().close(w.id);
  set({ installed: installed.filter((id) => id !== app.id) });
  const fs = useFs.getState();
  for (const n of Object.values(fs.nodes)) if (n.parentId === APPLICATIONS && n.content === app.id) fs.remove(n.id);
}

function GetButton({ app, progress, onGet }: { app: AppDef; progress: number | undefined; onGet: () => void }) {
  const installedNow = useSettings((s) => isInstalled(app) || s.installed.includes(app.id));
  if (progress !== undefined)
    return (
      <span
        role="progressbar"
        aria-label={`Installing ${app.name}`}
        aria-valuenow={Math.round(progress * 100)}
        className="grid size-7 place-items-center"
      >
        <svg viewBox="0 0 28 28" className="size-7 -rotate-90" aria-hidden="true">
          <circle cx="14" cy="14" r="11" fill="none" stroke="var(--line)" strokeWidth="3" />
          <circle
            cx="14"
            cy="14"
            r="11"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeDasharray={`${progress * 69} 69`}
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  return (
    <button
      type="button"
      className="h-6 min-w-16 rounded-full bg-hover px-4 font-bold text-[12px] text-accent uppercase hover:brightness-95"
      onClick={(e) => {
        e.stopPropagation();
        if (installedNow) useWindows.getState().open(app.id);
        else onGet();
      }}
    >
      {installedNow ? "Open" : "Get"}
    </button>
  );
}

export default function AppStore({ win }: AppProps) {
  useSettings((s) => s.installed);
  const [tab, setTab] = useState<Tab>("discover");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, number>>({});

  const listed = APPS.filter((a) => !a.hidden && a.id !== "appstore");
  const store = listed.filter((a) => a.optional);
  const builtIn = listed.filter((a) => !a.optional);
  const matches = (a: AppDef) => `${a.name} ${a.store?.tagline ?? ""}`.toLowerCase().includes(query.toLowerCase());

  const get = (app: AppDef) => {
    const start = performance.now();
    const tick = () => {
      const p = Math.min(1, (performance.now() - start) / INSTALL_MS);
      setProgress((all) => ({ ...all, [app.id]: p }));
      if (p < 1) requestAnimationFrame(tick);
      else {
        setProgress(({ [app.id]: _done, ...rest }) => rest);
        install(app);
      }
    };
    requestAnimationFrame(tick);
  };

  useEffect(() => useWindows.getState().update(win.id, { title: "App Store" }), [win.id]);
  useCommand(win.id, (command) => {
    if (command === "discover" || command === "updates") {
      setTab(command);
      setDetail(null);
    }
  });

  const app = APPS.find((a) => a.id === detail);
  const card = (a: AppDef) => (
    <div key={a.id} className="flex items-center gap-3 rounded-[12px] p-2 hover:bg-hover">
      <button type="button" className="size-14 shrink-0" aria-label={a.name} onClick={() => setDetail(a.id)}>
        <AppIcon app={a} />
      </button>
      <div className="min-w-0 flex-1 border-line border-b pb-2">
        <button type="button" className="block w-full min-w-0 text-left" onClick={() => setDetail(a.id)}>
          <span className="block truncate font-semibold text-[13px]">{a.name}</span>
          <span className="block truncate text-[12px] text-muted">{a.store?.tagline ?? "Made by Apple"}</span>
        </button>
        <span className="mt-1 block">
          <GetButton app={a} progress={progress[a.id]} onGet={() => get(a)} />
        </span>
      </div>
    </div>
  );

  return (
    <div className="flex h-full bg-surface">
      <nav className="titlebar sidebar m-2 flex w-[200px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col gap-1 px-2 pt-[42px] pb-2">
          <label className="search-field mb-2">
            <Search size={14} className="shrink-0" />
            <input
              aria-label="Search App Store"
              placeholder="Search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDetail(null);
              }}
            />
          </label>
          {(
            [
              ["discover", "Discover", <Compass key="d" size={15} />],
              ["updates", "Updates", <Download key="u" size={15} />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              className={`flex h-7 items-center gap-2 rounded-[9px] px-2 text-left ${tab === id && !query ? "bg-selected" : ""}`}
              onClick={() => {
                setTab(id);
                setQuery("");
                setDetail(null);
              }}
            >
              <span className="text-accent">{icon}</span>
              {label}
            </button>
          ))}
        </div>
      </nav>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="titlebar toolbar">
          {app && (
            <button type="button" className="btn" onClick={() => setDetail(null)}>
              <ChevronLeft size={13} className="inline" /> Back
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-8">
          {app ? (
            <article>
              <header className="flex items-center gap-5 border-line border-b pb-5">
                <span className="size-28 shrink-0">
                  <AppIcon app={app} />
                </span>
                <div className="flex-1">
                  <h1 className="font-bold text-[26px]">{app.name}</h1>
                  <p className="text-muted">{app.store?.tagline ?? "Made by Apple"}</p>
                  <div className="mt-3 flex items-center gap-3">
                    <GetButton app={app} progress={progress[app.id]} onGet={() => get(app)} />
                    {app.optional && isInstalled(app) && (
                      <button
                        type="button"
                        className="text-[12px] text-red-500"
                        onClick={async () => {
                          if (
                            await confirm(
                              win.id,
                              `Delete “${app.name}”?`,
                              "Deleting this app also removes it from the Dock.",
                              "Delete",
                              true,
                            )
                          )
                            uninstall(app);
                        }}
                      >
                        Delete App
                      </button>
                    )}
                  </div>
                </div>
              </header>
              <dl className="grid grid-cols-3 border-line border-b py-3 text-center text-[11px]">
                {(
                  [
                    ["Category", app.store?.category ?? "Utilities"],
                    ["Size", app.store?.size ?? "Built in"],
                    ["Developer", app.optional ? "macOS Web" : "Apple"],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-muted uppercase">{k}</dt>
                    <dd className="font-semibold text-[14px]">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 max-w-xl text-[13px] leading-relaxed">
                {app.store?.description ??
                  `${app.name} comes with your Mac. Open it from the Dock, Launchpad or the Applications folder.`}
              </p>
            </article>
          ) : query ? (
            <section>
              <h2 className="mb-3 font-bold text-[22px]">Results for “{query}”</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-4">
                {listed.filter(matches).map(card)}
              </div>
            </section>
          ) : tab === "updates" ? (
            <section>
              <h1 className="mb-1 font-bold text-[26px]">Updates</h1>
              <p className="mb-6 text-muted">All apps are up to date.</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-4">
                {listed.filter((a) => isInstalled(a)).map(card)}
              </div>
            </section>
          ) : (
            <>
              <h1 className="mb-4 font-bold text-[26px]">Discover</h1>
              {store[0] && (
                <button
                  type="button"
                  className="relative mb-8 flex h-56 w-full items-end overflow-hidden rounded-[18px] bg-gradient-to-br from-[#1d1d5b] via-[#3b2a8f] to-[#ff6a7f] p-6 text-left text-white"
                  onClick={() => setDetail(store[0]?.id ?? null)}
                >
                  <span className="absolute top-6 right-8 size-32 rotate-6 drop-shadow-2xl">
                    <AppIcon app={store[0]} />
                  </span>
                  <span>
                    <span className="flex items-center gap-1 font-semibold text-[11px] text-white/75 uppercase">
                      <Sparkles size={12} /> App of the Day
                    </span>
                    <span className="block font-bold text-[28px]">{store[0].name}</span>
                    <span className="block text-white/85">{store[0].store?.tagline}</span>
                  </span>
                </button>
              )}
              <h2 className="mb-2 font-bold text-[18px]">Get Started</h2>
              <div className="mb-8 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-4">{store.map(card)}</div>
              <h2 className="mb-2 font-bold text-[18px]">Made by Apple</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-4">{builtIn.map(card)}</div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

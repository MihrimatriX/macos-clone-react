import { useState } from "react";
import { APP_CATEGORIES, type AppCategory, type AppDef, categoryOf, visibleApps } from "../../os/apps";
import { APPLICATIONS } from "../../os/fs";
import { activateApp } from "../../os/hotkeys";
import { fuzzyScore } from "../../os/search";
import { useSettings } from "../../os/settings";
import { useSystem } from "../../os/system";
import { useWindows } from "../../os/windows";
import { AppIcon } from "../../ui/AppIcon";

export const APP_COLUMNS = 6;

/** Apps matching the query; without one, alphabetical. */
export function findApps(query: string, category: AppCategory | null): AppDef[] {
  const pool = visibleApps().filter((a) => !category || categoryOf(a) === category);
  const q = query.trim();
  if (!q) return pool.sort((a, b) => a.name.localeCompare(b.name));
  return pool
    .map((app) => ({ app, score: fuzzyScore(q, app.name) }))
    .filter((m): m is { app: AppDef; score: number } => m.score !== null)
    .sort((a, b) => b.score - a.score)
    .map((m) => m.app);
}

export const Chip = ({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) => (
  <button
    type="button"
    aria-pressed={on}
    className={`shrink-0 rounded-full px-3 py-1 text-[12px] ${on ? "bg-black/[0.12] font-medium dark:bg-white/20" : "text-muted hover:bg-hover hover:text-fg"}`}
    onClick={onClick}
  >
    {label}
  </button>
);

/** Tahoe's replacement for Launchpad: every app inside Spotlight, by category, as a grid or a list. */
export function AppsView({
  query,
  category,
  onCategory,
  list,
  active,
  onActive,
}: {
  query: string;
  category: AppCategory | null;
  onCategory: (category: AppCategory | null) => void;
  list: boolean;
  active: number;
  onActive: (index: number) => void;
}) {
  const recent = useSettings((s) => s.recentApps);
  const [pressed, setPressed] = useState<string | null>(null);
  const { closeOverlay, openContextMenu } = useSystem.getState();
  const apps = findApps(query, category);
  const all = visibleApps();
  const suggested = recent
    .map((id) => all.find((a) => a.id === id))
    .filter((a) => a !== undefined)
    .slice(0, APP_COLUMNS);

  const launch = (app: AppDef) => {
    closeOverlay();
    activateApp(app.id);
  };
  const tile = (app: AppDef, index: number | null) => (
    <button
      key={app.id}
      type="button"
      className={`flex flex-col items-center gap-1.5 rounded-[18px] px-1 pt-2.5 pb-2 text-[12px] ${index !== null && index === active ? "bg-black/[0.09] dark:bg-white/[0.14]" : ""}`}
      onMouseEnter={() => index !== null && onActive(index)}
      onPointerDown={() => setPressed(app.id)}
      onPointerUp={() => setPressed(null)}
      onClick={() => launch(app)}
      onContextMenu={(e) =>
        openContextMenu(e, [
          { label: "Open", onSelect: () => launch(app) },
          {
            label: "Show in Finder",
            onSelect: () => {
              closeOverlay();
              useWindows.getState().open("finder", { dirId: APPLICATIONS });
            },
          },
        ])
      }
    >
      <span className={`size-[62px] transition-transform ${pressed === app.id ? "scale-90 brightness-75" : ""}`}>
        <AppIcon app={app} />
      </span>
      <span className="max-w-full truncate">{app.name}</span>
    </button>
  );

  return (
    <>
      <div className="flex gap-0.5 overflow-x-auto px-3 pb-2">
        <Chip label="All" on={!category} onClick={() => onCategory(null)} />
        {APP_CATEGORIES.map((c) => (
          <Chip key={c} label={c} on={category === c} onClick={() => onCategory(c)} />
        ))}
      </div>
      <div className="h-[400px] overflow-y-auto border-line border-t px-3 pt-2 pb-3">
        {!query && !category && !list && suggested.length > 0 && (
          <>
            <h3 className="px-2 pt-1 font-semibold text-[11px] text-muted">Suggestions</h3>
            <div className="grid grid-cols-6 border-line border-b pb-2">{suggested.map((app) => tile(app, null))}</div>
          </>
        )}
        {list ? (
          <ul aria-label="Applications">
            {apps.map((app, i) => (
              <li key={app.id}>
                <button
                  type="button"
                  className={`flex h-10 w-full items-center gap-3 rounded-[12px] px-2.5 text-left ${i === active ? "bg-black/[0.09] dark:bg-white/[0.14]" : ""}`}
                  onMouseEnter={() => onActive(i)}
                  onClick={() => launch(app)}
                >
                  <span className="size-7">
                    <AppIcon app={app} />
                  </span>
                  <span className="flex-1 text-[14px]">{app.name}</span>
                  <span className="text-muted text-xs">{categoryOf(app)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid grid-cols-6 pt-1">{apps.map((app, i) => tile(app, i))}</div>
        )}
        {!apps.length && <p className="pt-16 text-center text-muted">No Applications Found</p>}
      </div>
    </>
  );
}

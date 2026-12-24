import { Phone, Search } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { endCall, useCall } from "../apps/phone/store";
import { type AppDef, flattenMenu, getApp, type MenuEntry, menusFor } from "../os/apps";
import { useBattery } from "../os/battery";
import { displayName, useFs } from "../os/fs";
import { activateApp, runCommand } from "../os/hotkeys";
import { hourStyle, LOCALE } from "../os/locale";
import { useMusic } from "../os/music";
import { powerOff } from "../os/power";
import { useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import { formatLeft, useCountdown, useNow } from "../os/timer";
import { useUndo } from "../os/undo";
import { activeAppId, openNode, useWindows } from "../os/windows";
import { Logo } from "../ui/AppIcons";
import { BatteryIcon } from "../ui/BatteryIcon";
import { type MenuItem, MenuList } from "../ui/Menu";
import { type ControlDef, getControl, statusHook } from "./controls";

/** Apps and documents used lately, as the Recent Items submenu lists them. */
function recentItems(): MenuItem[] {
  const { recentApps, set } = useSettings.getState();
  const heading = (label: string): MenuItem => ({ label, disabled: true, icon: null });
  const documents = Object.values(useFs.getState().nodes)
    .filter((n) => n.kind === "file" && n.mime !== "application/x-app" && n.parentId && !n.origin)
    .sort((a, b) => b.modifiedAt - a.modifiedAt)
    .slice(0, 5);
  return [
    heading("Applications"),
    ...recentApps.slice(0, 5).map((id) => ({ label: getApp(id).name, icon: null, onSelect: () => activateApp(id) })),
    "sep",
    heading("Documents"),
    ...documents.map((n) => ({ label: displayName(n), icon: null, onSelect: () => openNode(n.id) })),
    "sep",
    { label: "Clear Menu", icon: null, onSelect: () => set({ recentApps: [] }) },
  ];
}

const systemMenu = (): MenuItem[] => [
  { label: "About This Mac", onSelect: () => runCommand("about") },
  "sep",
  { label: "System Settings…", onSelect: () => runCommand("settings") },
  { label: "App Store…", onSelect: () => activateApp("appstore") },
  "sep",
  { label: "Recent Items", items: recentItems() },
  "sep",
  { label: "Force Quit…", shortcut: "⌥⌘⎋", onSelect: () => useSystem.getState().toggle("force-quit") },
  "sep",
  { label: "Sleep", onSelect: () => useSystem.getState().setPhase("sleep") },
  { label: "Restart…", onSelect: () => powerOff("restart") },
  { label: "Shut Down…", onSelect: () => powerOff("shutdown") },
  "sep",
  { label: "Lock Screen", shortcut: "⌃⌘Q", onSelect: () => useSystem.getState().setPhase("login") },
  { label: "Log Out…", shortcut: "⇧⌘Q", onSelect: () => powerOff("logout") },
];

/** Finder's Undo and Redo items name the action they would reverse, as NSUndoManager does. */
function toItem(entry: MenuEntry, app: AppDef): MenuItem {
  if (entry === "sep") return entry;
  if (entry.items) return { label: entry.label, items: entry.items.map((sub) => toItem(sub, app)) };
  const item = { label: entry.label, shortcut: entry.shortcut, onSelect: () => runCommand(entry.command) };
  if (app.id !== "finder" || (entry.command !== "undo" && entry.command !== "redo")) return item;
  const { past, future } = useUndo.getState();
  const next = entry.command === "undo" ? past.at(-1) : future.at(-1);
  return { ...item, label: next ? `${entry.label} ${next.label}` : entry.label, disabled: !next };
}

/** Help menu: a search field that finds any command in the app's menus, as macOS's Help search does. */
function HelpMenu({ app, onClose }: { app: AppDef; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const needle = query.trim().toLowerCase();
  const hits = needle
    ? menusFor(app)
        .filter((m) => m.title !== "Help")
        .flatMap((m) =>
          flattenMenu(m.items).flatMap((item) =>
            item.label.toLowerCase().includes(needle) ? [{ menu: m.title, item }] : [],
          ),
        )
        .slice(0, 8)
    : [];
  const run = (command: string) => {
    onClose();
    runCommand(command);
  };
  return (
    <div className="menu-panel absolute top-7 left-0 w-72" role="menu">
      <label className="search-field mx-1 mb-1 h-6">
        <Search size={12} className="shrink-0" />
        <input
          // biome-ignore lint/a11y/noAutofocus: the Help menu opens straight into its search field
          autoFocus
          aria-label="Search menus"
          placeholder="Search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            const hit = hits[active];
            if (e.key === "ArrowDown") setActive(Math.min(hits.length - 1, active + 1));
            else if (e.key === "ArrowUp") setActive(Math.max(0, active - 1));
            else if (e.key === "Enter" && hit) run(hit.item.command);
            else if (e.key === "Escape") onClose();
            else return;
            e.preventDefault();
          }}
        />
      </label>
      {needle && !hits.length && <p className="px-3 py-1 text-muted text-xs">No results</p>}
      {hits.length > 0 && <p className="px-3 pt-1 pb-0.5 font-semibold text-[11px] text-muted">Menu Items</p>}
      {hits.map((hit, i) => (
        <div
          key={`${hit.menu}:${hit.item.command}:${hit.item.label}`}
          role="menuitem"
          tabIndex={-1}
          data-active={active === i}
          className="menu-item"
          onMouseEnter={() => setActive(i)}
          onClick={() => run(hit.item.command)}
          onKeyDown={() => undefined}
        >
          <span className="w-3" />
          <span className="flex-1 truncate">
            <span className="text-muted">{hit.menu} ▸ </span>
            {hit.item.label}
          </span>
          {hit.item.shortcut && <span className="tracking-widest opacity-60">{hit.item.shortcut}</span>}
        </div>
      ))}
      <hr className="mx-2 my-1 border-line" />
      <div role="menuitem" tabIndex={-1} className="menu-item" onClick={() => run("help")} onKeyDown={() => undefined}>
        <span className="w-3" />
        <span className="flex-1">{app.name} Help</span>
      </div>
    </div>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  const h24 = useSettings((s) => s.clock24h);
  const seconds = useSettings((s) => s.clockSeconds);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  // Two separate formats give macOS's "Sun 4 Oct  03:17" without the locale's comma.
  return [
    now.toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "short" }).replace(",", ""),
    now.toLocaleTimeString(LOCALE, {
      hour: hourStyle(h24),
      minute: "2-digit",
      second: seconds ? "2-digit" : undefined,
      hour12: !h24,
    }),
  ];
}

function BarButton({
  label,
  onClick,
  children,
  open = false,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-open={open || undefined}
      className={`flex h-6 items-center rounded-full border border-transparent px-2.5 ${open ? "glass-thick" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** The two-switch glyph that opens Control Center. */
const ControlsGlyph = () => (
  <svg viewBox="0 0 18 14" width="18" height="14" aria-hidden="true">
    <rect x=".6" y=".6" width="16.8" height="5.6" rx="2.8" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="14" cy="3.4" r="2" fill="currentColor" />
    <rect y="7.8" width="18" height="6.2" rx="3.1" fill="currentColor" />
    <circle cx="3.4" cy="10.9" r="1.9" fill="var(--bolt-edge)" />
  </svg>
);

/** A control living in the menu bar: it opens its options below, or just runs. */
function Extra({ control }: { control: ControlDef }) {
  const { icon, on, detail } = statusHook(control)();
  const battery = useBattery();
  const percent = useSettings((s) => s.batteryPercent);
  const open = useSystem((s) => s.overlay === `extra:${control.id}`);
  const { toggle } = useSystem.getState();
  const Icon = icon ?? control.icon;
  // Now Playing shows up only while there is something to control.
  const idle = useMusic((s) => control.id === "nowplaying" && !s.queue.length);
  if (idle || (control.id === "battery" && !battery)) return null;
  return (
    <div className="relative">
      <BarButton
        label={detail ? `${control.name}, ${detail}` : control.name}
        open={open}
        onClick={() => (control.Detail ? toggle(`extra:${control.id}`) : control.run?.())}
      >
        {control.id === "battery" && battery ? (
          <span className="flex items-center gap-1.5 text-xs">
            {percent && `${Math.round(battery.level * 100)}%`}
            <BatteryIcon {...battery} />
          </span>
        ) : (
          <Icon
            size={16}
            strokeWidth={2.25}
            className={control.run && !on && control.id !== "wifi" ? "opacity-60" : ""}
          />
        )}
      </BarButton>
      {open && control.Detail && (
        <div
          data-open
          className="menu-panel absolute top-7 right-0 w-[280px] rounded-[20px] p-2 font-normal [text-shadow:none]"
        >
          <control.Detail />
        </div>
      )}
    </div>
  );
}

/** Live Activities: a running timer or call keeps a tinted pill in the menu bar. */
function LiveActivities() {
  const countdown = useCountdown((s) => s.current);
  const call = useCall((s) => s.call);
  const now = useNow(countdown !== null || call !== null);
  const toggle = useSystem((s) => s.toggle);
  const timer = getControl("timer");
  const open = useSystem((s) => s.overlay === "extra:timer");
  return (
    <>
      {call && (
        <button
          type="button"
          aria-label="End call"
          title="End call"
          className="mx-1 flex h-[22px] items-center gap-1.5 rounded-full bg-[#30c552] px-2.5 text-white text-xs tabular-nums [text-shadow:none]"
          onClick={endCall}
        >
          <Phone size={11} fill="currentColor" />
          {call.answeredAt ? formatLeft(now - call.answeredAt) : "Calling"}
        </button>
      )}
      {countdown && timer?.Detail && (
        <div className="relative">
          <button
            type="button"
            aria-label="Timer"
            data-open={open || undefined}
            className="mx-1 flex h-[22px] items-center gap-1.5 rounded-full bg-black/80 px-2 text-[#ffb340] text-xs tabular-nums [text-shadow:none]"
            onClick={() => toggle("extra:timer")}
          >
            <svg viewBox="0 0 20 20" className="size-3.5 -rotate-90" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeOpacity=".3" strokeWidth="3" />
              <circle
                cx="10"
                cy="10"
                r="8"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={`${(Math.max(0, countdown.endsAt - now) / countdown.total) * 50.3} 50.3`}
              />
            </svg>
            {formatLeft(countdown.endsAt - now)}
          </button>
          {open && (
            <div
              data-open
              className="menu-panel absolute top-7 right-0 w-[260px] rounded-[20px] p-2 font-normal [text-shadow:none]"
            >
              <timer.Detail />
            </div>
          )}
        </div>
      )}
    </>
  );
}

export function MenuBar() {
  const app = getApp(useWindows(activeAppId));
  const extras = useSettings((s) => s.menuExtras);
  const hide = useSettings((s) => s.menuBarHide);
  const backed = useSettings((s) => s.menuBarBackground);
  const toggle = useSystem((s) => s.toggle);
  const overlay = useSystem((s) => s.overlay);
  const clock = useClock();
  const [open, setOpen] = useState<number | null>(null);
  // Where it is set to hide, the menu bar stays away until the pointer touches the top edge.
  const fullscreen = useWindows((s) => s.spaces.find((sp) => sp.id === s.space)?.kind === "full");
  const [revealed, setRevealed] = useState(false);
  const hides = hide === "always" || hide === (fullscreen ? "fullscreen" : "desktop");
  const tucked = hides && !revealed && open === null && !overlay?.startsWith("extra:");

  const menus = [
    { name: "System menu", title: <Logo size={17} />, items: open === 0 ? systemMenu() : [] },
    ...menusFor(app).map((m, i) => ({
      name: m.title,
      title: i === 0 ? <b>{m.title}</b> : m.title,
      items: m.items.map((entry) => toItem(entry, app)),
    })),
  ];

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (open === null || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    setOpen((open + (e.key === "ArrowRight" ? 1 : menus.length - 1)) % menus.length);
  };

  // The panels' own backdrops start below the menu bar, so its other items work at once while one is open.
  const { closeOverlay } = useSystem.getState();
  const onMouseDown = (e: React.MouseEvent) => {
    if (overlay && overlay !== "mission" && !(e.target as Element).closest("[data-open]")) closeOverlay();
  };

  return (
    <>
      {open !== null && <div className="fixed inset-0 z-[1000]" onMouseDown={() => setOpen(null)} />}
      {overlay?.startsWith("extra:") && <div className="fixed inset-0 z-[1000]" onMouseDown={closeOverlay} />}
      {hides && <div className="fixed inset-x-0 top-0 z-[1002] h-1" onMouseEnter={() => setRevealed(true)} />}
      <header
        // Tahoe draws the menu bar with no backing at all; a faint halo keeps text legible on busy wallpapers.
        // "Show menu bar background" and full-screen apps give it a frosted one.
        className={`fixed inset-x-0 top-0 z-[1001] flex h-8 items-center px-2.5 font-medium text-[13px] text-black/85 transition-transform duration-200 [text-shadow:0_0_6px_rgb(255_255_255/0.45)] dark:text-white dark:[text-shadow:0_1px_3px_rgb(0_0_0/0.4)] [&_svg]:shrink-0 ${
          fullscreen || backed
            ? "glass-thick rounded-none [--glass-shadow:0_0.5px_0_var(--line)] [text-shadow:none]"
            : ""
        } ${tucked ? "-translate-y-full" : ""}`}
        onKeyDown={onKeyDown}
        onMouseDown={onMouseDown}
        onMouseLeave={() => setRevealed(false)}
      >
        {menus.map((menu, i) => (
          <div key={menu.name} className="relative" onMouseEnter={() => open !== null && setOpen(i)}>
            <BarButton label={menu.name} open={open === i} onClick={() => setOpen(open === i ? null : i)}>
              {menu.title}
            </BarButton>
            {open === i &&
              (menu.name === "Help" ? (
                <HelpMenu app={app} onClose={() => setOpen(null)} />
              ) : (
                <MenuList items={menu.items} onClose={() => setOpen(null)} className="absolute top-7 left-0" />
              ))}
          </div>
        ))}
        <div className="ml-auto flex items-center">
          <LiveActivities />
          {extras.map((id) => {
            const control = getControl(id);
            return control && <Extra key={id} control={control} />;
          })}
          <BarButton label="Spotlight" open={overlay === "spotlight"} onClick={() => toggle("spotlight")}>
            <Search size={14} strokeWidth={2.5} />
          </BarButton>
          <BarButton label="Control Center" open={overlay === "control"} onClick={() => toggle("control")}>
            <ControlsGlyph />
          </BarButton>
          <BarButton
            label="Notification Center"
            open={overlay === "notifications"}
            onClick={() => toggle("notifications")}
          >
            <span className="flex gap-2 tabular-nums">
              <span>{clock[0]}</span>
              <span>{clock[1]}</span>
            </span>
          </BarButton>
        </div>
      </header>
    </>
  );
}

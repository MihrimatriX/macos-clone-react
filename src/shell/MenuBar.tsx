import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Search,
  SlidersHorizontal,
  Wifi,
  WifiOff,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { type AppDef, flattenMenu, getApp, type MenuEntry, menusFor } from "../os/apps";
import { runCommand } from "../os/hotkeys";
import { powerOff } from "../os/power";
import { useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import { useUndo } from "../os/undo";
import { activeAppId, useWindows } from "../os/windows";
import { Logo } from "../ui/AppIcons";
import { type MenuItem, MenuList } from "../ui/Menu";

const systemMenu: MenuItem[] = [
  { label: "About This Mac", onSelect: () => runCommand("about") },
  "sep",
  { label: "System Settings…", onSelect: () => runCommand("settings") },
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

interface BatteryManager extends EventTarget {
  level: number;
  charging: boolean;
}

function useBattery() {
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> };
    let manager: BatteryManager | undefined;
    const update = () => manager && setBattery({ level: manager.level, charging: manager.charging });
    nav.getBattery?.().then((m) => {
      manager = m;
      update();
      m.addEventListener("levelchange", update);
      m.addEventListener("chargingchange", update);
    });
    return () => {
      manager?.removeEventListener("levelchange", update);
      manager?.removeEventListener("chargingchange", update);
    };
  }, []);
  return battery;
}

function BatteryIcon({ level, charging }: { level: number; charging: boolean }) {
  if (charging) return <BatteryCharging size={18} />;
  if (level > 0.7) return <BatteryFull size={18} />;
  if (level > 0.3) return <BatteryMedium size={18} />;
  return <BatteryLow size={18} />;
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
    now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }),
    now.toLocaleTimeString(undefined, {
      hour: "2-digit",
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
      className={`flex h-6 items-center rounded-full border border-transparent px-2.5 ${open ? "glass-thick" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function MenuBar() {
  const app = getApp(useWindows(activeAppId));
  const wifi = useSettings((s) => s.wifi);
  const toggle = useSystem((s) => s.toggle);
  const overlay = useSystem((s) => s.overlay);
  const battery = useBattery();
  const clock = useClock();
  const [open, setOpen] = useState<number | null>(null);
  // Over a full-screen Space the menu bar hides until the pointer touches the top edge.
  const fullscreen = useWindows((s) => s.spaces.find((sp) => sp.id === s.space)?.kind === "full");
  const [revealed, setRevealed] = useState(false);
  const tucked = fullscreen && !revealed && open === null;

  const menus = [
    { name: "System menu", title: <Logo size={16} />, items: systemMenu },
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

  return (
    <>
      {open !== null && <div className="fixed inset-0 z-[1000]" onMouseDown={() => setOpen(null)} />}
      {fullscreen && <div className="fixed inset-x-0 top-0 z-[1002] h-1" onMouseEnter={() => setRevealed(true)} />}
      <header
        // Tahoe draws the menu bar with no backing at all; a faint halo keeps text legible on busy wallpapers.
        // Over full-screen apps it gets a frosted backing, since it slides down over content.
        className={`fixed inset-x-0 top-0 z-[1001] flex h-8 items-center px-2.5 font-medium text-[13px] text-black/85 transition-transform duration-200 [text-shadow:0_0_6px_rgb(255_255_255/0.45)] dark:text-white dark:[text-shadow:0_1px_3px_rgb(0_0_0/0.4)] [&_svg]:shrink-0 ${
          fullscreen ? "glass-thick rounded-none" : ""
        } ${tucked ? "-translate-y-full" : ""}`}
        onKeyDown={onKeyDown}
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
          {battery && (
            <span className="flex items-center gap-1.5 px-2.5 text-xs" title={`${Math.round(battery.level * 100)}%`}>
              {Math.round(battery.level * 100)}%
              <BatteryIcon {...battery} />
            </span>
          )}
          <BarButton label="Wi-Fi" onClick={() => toggle("control")}>
            {wifi ? <Wifi size={15} strokeWidth={2.25} /> : <WifiOff size={15} strokeWidth={2.25} />}
          </BarButton>
          <BarButton label="Spotlight" open={overlay === "spotlight"} onClick={() => toggle("spotlight")}>
            <Search size={14} strokeWidth={2.5} />
          </BarButton>
          <BarButton label="Control Center" open={overlay === "control"} onClick={() => toggle("control")}>
            <SlidersHorizontal size={14} strokeWidth={2.25} />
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

import {
  Bell,
  Bluetooth,
  Cog,
  Image,
  Keyboard,
  Lock,
  type LucideIcon,
  Monitor,
  Moon,
  Palette,
  PanelBottom,
  PanelTop,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UserRound,
  Volume2,
  Wifi,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import type { AppProps } from "../../os/apps";
import { findPanes } from "../../os/panes";
import { useSettings } from "../../os/settings";
import { useWindows } from "../../os/windows";
import { Avatar } from "../../ui/Avatar";
import { Sidebar } from "../../ui/Sidebar";
import { ResetPane, UsersPane } from "./account";
import { AppearancePane } from "./appearance";
import { ControlCenterPane, MenuBarPane, SpotlightPane } from "./desktop";
import { DockPane, WallpaperPane } from "./panes";
import {
  BluetoothPane,
  DisplaysPane,
  FocusPane,
  GeneralPane,
  KeyboardPane,
  LockScreenPane,
  NotificationsPane,
  SoundPane,
  WifiPane,
} from "./system";

const DEFAULT_PANE = "Appearance";

interface Pane {
  icon: LucideIcon;
  color: string;
  Content: () => ReactNode;
  /** Starts a new sidebar group, as System Settings separates its sections. */
  section: number;
}

const PANES: Record<string, Pane> = {
  "Wi-Fi": { icon: Wifi, color: "#007aff", Content: WifiPane, section: 0 },
  Bluetooth: { icon: Bluetooth, color: "#007aff", Content: BluetoothPane, section: 0 },
  General: { icon: Cog, color: "#8e8e93", Content: GeneralPane, section: 1 },
  Appearance: { icon: Palette, color: "#1c1c1e", Content: AppearancePane, section: 1 },
  "Control Center": { icon: SlidersHorizontal, color: "#8e8e93", Content: ControlCenterPane, section: 1 },
  "Desktop & Dock": { icon: PanelBottom, color: "#1c1c1e", Content: DockPane, section: 1 },
  Displays: { icon: Monitor, color: "#007aff", Content: DisplaysPane, section: 1 },
  "Menu Bar": { icon: PanelTop, color: "#1c1c1e", Content: MenuBarPane, section: 1 },
  Spotlight: { icon: Search, color: "#8e8e93", Content: SpotlightPane, section: 1 },
  Wallpaper: { icon: Image, color: "#30b0c7", Content: WallpaperPane, section: 1 },
  Notifications: { icon: Bell, color: "#ff3b30", Content: NotificationsPane, section: 2 },
  Sound: { icon: Volume2, color: "#ff2d55", Content: SoundPane, section: 2 },
  Focus: { icon: Moon, color: "#5e5ce6", Content: FocusPane, section: 2 },
  "Lock Screen": { icon: Lock, color: "#1c1c1e", Content: LockScreenPane, section: 3 },
  "Users & Groups": { icon: UserRound, color: "#007aff", Content: UsersPane, section: 3 },
  Keyboard: { icon: Keyboard, color: "#8e8e93", Content: KeyboardPane, section: 4 },
  "Transfer or Reset": { icon: RotateCcw, color: "#8e8e93", Content: ResetPane, section: 4 },
};

export default function Settings({ win }: AppProps) {
  const userName = useSettings((s) => s.userName);
  const [query, setQuery] = useState("");
  const pane = win.props.pane && PANES[win.props.pane] ? win.props.pane : DEFAULT_PANE;
  const Content = PANES[pane]?.Content ?? (() => null);
  const show = (id: string) => useWindows.getState().update(win.id, { props: { ...win.props, pane: id } });

  const found = findPanes(query);
  const items = Object.entries(PANES)
    .filter(([id]) => found.includes(id))
    .map(([id, { icon: Icon, color, section }]) => ({
      section,
      id,
      label: id,
      icon: (
        <span className="grid size-5 shrink-0 place-items-center rounded-[5px] shadow-sm" style={{ background: color }}>
          <Icon className="size-3 text-white" strokeWidth={2.25} />
        </span>
      ),
    }));

  const header = (
    <>
      <label className="search-field">
        <Search size={14} className="shrink-0" />
        <input
          aria-label="Search settings"
          placeholder="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && items[0] && show(items[0].id)}
        />
      </label>
      <button
        type="button"
        className={`flex items-center gap-2.5 rounded-[7px] p-1.5 text-left ${pane === "Users & Groups" ? "bg-selected" : ""}`}
        onClick={() => show("Users & Groups")}
      >
        <Avatar size={34} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{userName}</span>
          <span className="block text-muted text-xs">Guest Account</span>
        </span>
      </button>
    </>
  );

  return (
    <div className="flex h-full">
      <Sidebar
        sections={[...new Set(items.map((i) => i.section))].map((section) => ({
          items: items.filter((i) => i.section === section),
        }))}
        active={pane}
        onSelect={show}
        header={header}
      />
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        <div className="titlebar toolbar">
          <h1 className="font-bold text-[15px]">{pane}</h1>
        </div>
        <section className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          <Content />
        </section>
      </div>
    </div>
  );
}

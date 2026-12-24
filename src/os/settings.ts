import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_24H } from "./locale";

export type Appearance = "light" | "dark" | "auto";
export type DockPosition = "bottom" | "left" | "right";

export interface DockSettings {
  size: number;
  /** Peak scale under the pointer; 1 disables magnification. */
  magnify: number;
  position: DockPosition;
  autohide: boolean;
}

/** Tahoe's Icon & widget styles. */
export type IconStyle = "default" | "dark" | "clear" | "tinted";
/** Which variant of a Dark, Clear or Tinted icon style shows; "auto" follows the appearance. */
export type IconShade = "auto" | "light" | "dark";
export type GlassLook = "clear" | "tinted";
export type SidebarSize = "small" | "medium" | "large";
export type MenuBarHide = "always" | "desktop" | "fullscreen" | "never";

/** A Control Center module and how many cells it spans, e.g. "2x1". */
export interface ControlSlot {
  id: string;
  size: ControlSize;
}
export type ControlSize = "1x1" | "2x1" | "2x2" | "4x1";

export type MinimizeEffect = "genie" | "scale";
export type TitleBarAction = "zoom" | "fill" | "minimize" | "none";
export type HotCorner = "tl" | "tr" | "bl" | "br";
export type HotCornerAction =
  | "none"
  | "mission"
  | "app-windows"
  | "desktop"
  | "notifications"
  | "launchpad"
  | "screensaver"
  | "display-sleep"
  | "lock";

export const HOT_CORNER_ACTIONS: Record<HotCornerAction, string> = {
  none: "-",
  mission: "Mission Control",
  "app-windows": "Application Windows",
  desktop: "Desktop",
  notifications: "Notification Center",
  launchpad: "Apps",
  screensaver: "Start Screen Saver",
  "display-sleep": "Put Display to Sleep",
  lock: "Lock Screen",
};

/** A window to bring back after Restart or Log Out with "Reopen windows" checked. */
export interface SavedWindow {
  appId: string;
  props: Record<string, string | boolean | undefined>;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SettingsData {
  appearance: Appearance;
  accent: string;
  wallpaper: number;
  dock: DockSettings;
  userName: string;
  avatar: string;
  brightness: number;
  wifi: boolean;
  bluetooth: boolean;
  /** Apps taken out of the Dock (Options → Keep in Dock); they still show while running. */
  unpinned: string[];
  /** Apps opened right after login (Options → Open at Login). */
  loginItems: string[];
  minimizeEffect: MinimizeEffect;
  titleBarDoubleClick: TitleBarAction;
  stageManager: boolean;
  /** Sequoia tiling: dragging a window to a screen edge or corner tiles it. */
  edgeTiling: boolean;
  tileMargins: boolean;
  hotCorners: Record<HotCorner, HotCornerAction>;
  /** Windows to reopen at the next login. */
  reopen: SavedWindow[];
  wifiNetwork: string;
  /** Names of paired Bluetooth devices that are connected. */
  btConnected: string[];
  /** Focus (Do Not Disturb): notifications go straight to Notification Center. */
  focus: boolean;
  /** Apps whose notifications are turned off in Notifications settings. */
  mutedApps: string[];
  notificationPreviews: boolean;
  alertVolume: number;
  uiSounds: boolean;
  nightShift: boolean;
  /** 0 (less warm) … 1 (more warm). */
  nightShiftWarmth: number;
  clock24h: boolean;
  clockSeconds: boolean;
  /** Minutes of inactivity before the screen saver starts; 0 = never. */
  screenSaverAfter: number;
  /** Ask for the password when the screen saver ends. */
  requirePassword: boolean;
  keyRepeat: number;
  /** Apps installed from the App Store. */
  installed: string[];
  iconStyle: IconStyle;
  iconShade: IconShade;
  /** Colour of tinted icons; "" follows the accent colour. */
  iconTint: string;
  /** Folder colour; "" is the standard blue. */
  folderColor: string;
  /** Text selection colour; "" follows the accent colour. */
  highlight: string;
  glass: GlassLook;
  sidebarSize: SidebarSize;
  tintWindows: boolean;
  scrollBars: "scrolling" | "always";
  menuBarBackground: boolean;
  menuBarHide: MenuBarHide;
  /** Controls shown in the menu bar, left to right (see shell/controls). */
  menuExtras: string[];
  batteryPercent: boolean;
  controls: ControlSlot[];
  airdrop: boolean;
  /** Dock order, by app id; apps missing from it follow in registry order. */
  dockOrder: string[];
  /** Spotlight quick keys, by action id. */
  quickKeys: Record<string, string>;
  /** Apps by last launch, newest first; feeds Spotlight's suggestions. */
  recentApps: string[];
  /** Hours Spotlight keeps copied items; 0 turns clipboard history off. */
  clipboardHours: number;
}

export const DEFAULT_CONTROLS: ControlSlot[] = [
  { id: "wifi", size: "2x1" },
  { id: "nowplaying", size: "2x2" },
  { id: "bluetooth", size: "1x1" },
  { id: "airdrop", size: "1x1" },
  { id: "focus", size: "2x1" },
  { id: "stage", size: "1x1" },
  { id: "fullscreen", size: "1x1" },
  { id: "display", size: "4x1" },
  { id: "sound", size: "4x1" },
  { id: "darkmode", size: "1x1" },
  { id: "timer", size: "1x1" },
  { id: "calculator", size: "1x1" },
  { id: "note", size: "1x1" },
];
export const DEFAULT_EXTRAS = ["nowplaying", "battery", "wifi"];
const DOCK_ORDER =
  "finder safari messages mail maps photos phone calendar contacts reminders notes music journal games preview textedit calculator terminal appstore settings";

interface SettingsState extends SettingsData {
  set: (patch: Partial<SettingsData>) => void;
  setDock: (patch: Partial<DockSettings>) => void;
}

export const ACCENTS = ["#007aff", "#a550a7", "#f74f9e", "#ff5257", "#f7821b", "#ffc600", "#62ba46", "#8c8c8c"];

const defaults: SettingsData = {
  appearance: "auto",
  accent: "#007aff",
  wallpaper: 0,
  dock: { size: 52, magnify: 1.6, position: "bottom", autohide: false },
  userName: "Guest",
  avatar: "",
  brightness: 1,
  wifi: true,
  bluetooth: true,
  unpinned: ["activity", "contacts", "preview", "textedit", "calculator"],
  loginItems: [],
  minimizeEffect: "genie",
  titleBarDoubleClick: "zoom",
  stageManager: false,
  edgeTiling: true,
  tileMargins: false,
  hotCorners: { tl: "none", tr: "none", bl: "none", br: "none" },
  reopen: [],
  wifiNetwork: "Home Network",
  btConnected: ["Magic Keyboard"],
  focus: false,
  mutedApps: [],
  notificationPreviews: true,
  alertVolume: 0.6,
  uiSounds: true,
  nightShift: false,
  nightShiftWarmth: 0.5,
  clock24h: DEFAULT_24H,
  clockSeconds: false,
  screenSaverAfter: 0,
  requirePassword: true,
  keyRepeat: 0.6,
  installed: [],
  iconStyle: "default",
  iconShade: "auto",
  iconTint: "",
  folderColor: "",
  highlight: "",
  glass: "clear",
  sidebarSize: "medium",
  tintWindows: true,
  scrollBars: "scrolling",
  menuBarBackground: false,
  menuBarHide: "fullscreen",
  menuExtras: DEFAULT_EXTRAS,
  batteryPercent: true,
  controls: DEFAULT_CONTROLS,
  airdrop: true,
  dockOrder: DOCK_ORDER.split(" "),
  quickKeys: {},
  recentApps: [],
  clipboardHours: 8,
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults,
      set: (patch) => set(patch),
      setDock: (patch) => set((s) => ({ dock: { ...s.dock, ...patch } })),
    }),
    {
      name: "settings",
      version: 1,
      // The first version defaulted to a 12-hour clock everywhere; follow the region instead.
      migrate: (persisted) => {
        const old = persisted as Partial<SettingsData>;
        return { ...old, clock24h: old.clock24h || DEFAULT_24H } as SettingsState;
      },
    },
  ),
);

const darkQuery = typeof matchMedia === "undefined" ? null : matchMedia("(prefers-color-scheme: dark)");

function subscribeDark(onChange: () => void) {
  darkQuery?.addEventListener("change", onChange);
  return () => darkQuery?.removeEventListener("change", onChange);
}

export function useIsDark() {
  const appearance = useSettings((s) => s.appearance);
  const systemDark = useSyncExternalStore(subscribeDark, () => darkQuery?.matches ?? false);
  return appearance === "dark" || (appearance === "auto" && systemDark);
}

/** The icon style as CSS sees it: "default", "dark", or a clear/tinted style with its shade. */
export function useIconLook() {
  const style = useSettings((s) => s.iconStyle);
  const shade = useSettings((s) => s.iconShade);
  const dark = useIsDark();
  const isDark = shade === "auto" ? dark : shade === "dark";
  if (style === "default") return "default";
  if (style === "dark") return isDark ? "dark" : "default";
  return `${style}-${isDark ? "dark" : "light"}`;
}

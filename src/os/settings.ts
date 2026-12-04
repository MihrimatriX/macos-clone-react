import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Appearance = "light" | "dark" | "auto";
export type DockPosition = "bottom" | "left" | "right";

export interface DockSettings {
  size: number;
  /** Peak scale under the pointer; 1 disables magnification. */
  magnify: number;
  position: DockPosition;
  autohide: boolean;
}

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
  launchpad: "Launchpad",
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
}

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
  unpinned: ["activity", "contacts"],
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
  clock24h: false,
  clockSeconds: false,
  screenSaverAfter: 0,
  requirePassword: true,
  keyRepeat: 0.6,
  installed: [],
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults,
      set: (patch) => set(patch),
      setDock: (patch) => set((s) => ({ dock: { ...s.dock, ...patch } })),
    }),
    { name: "settings" },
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

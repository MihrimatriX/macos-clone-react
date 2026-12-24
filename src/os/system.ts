import { create } from "zustand";
import type { MenuItem } from "../ui/Menu";
import type { DockPosition } from "./settings";

export type Phase = "boot" | "login" | "desktop" | "sleep" | "off";
/** Only one full-screen overlay or panel is visible at a time. */
export type Overlay = "spotlight" | "mission" | "control" | "notifications" | "force-quit" | `extra:${string}` | null;
/** Spotlight's views: everything, or one of the four it can browse (⌘1–⌘4). */
export type SpotlightMode = "all" | "apps" | "files" | "actions" | "clipboard";

interface ContextMenuState {
  x: number;
  y: number;
  items: MenuItem[];
  /** Set for Dock menus, which open beside the icon on the side away from the screen edge. */
  dock?: DockPosition;
}

interface SystemState {
  phase: Phase;
  overlay: Overlay;
  spotlight: SpotlightMode;
  /** Index into the ⌘Tab app list while the switcher is held open. */
  switcher: number | null;
  contextMenu: ContextMenuState | null;
  /** App whose windows Mission Control shows alone (App Exposé); null shows every window. */
  expose: string | null;
  /** Show Desktop (⌘F3 or a hot corner): every window is pushed aside. */
  showDesktop: boolean;
  screensaver: boolean;
  setShowDesktop: (on: boolean) => void;
  setScreensaver: (on: boolean) => void;
  setPhase: (phase: Phase) => void;
  toggle: (overlay: Exclude<Overlay, null>) => void;
  /** Opens Spotlight in a view, or closes it when that view is already up. */
  toggleSpotlight: (mode: SpotlightMode) => void;
  showAppWindows: (appId: string) => void;
  closeOverlay: () => void;
  setSwitcher: (index: number | null) => void;
  openContextMenu: (
    e: { clientX: number; clientY: number; preventDefault: () => void },
    items: MenuItem[],
    dock?: DockPosition,
  ) => void;
  closeContextMenu: () => void;
}

export const useSystem = create<SystemState>()((set) => ({
  phase: "boot",
  overlay: null,
  spotlight: "all",
  switcher: null,
  contextMenu: null,
  expose: null,
  showDesktop: false,
  screensaver: false,
  setShowDesktop: (showDesktop) => set({ showDesktop, overlay: null }),
  setScreensaver: (screensaver) => set({ screensaver }),
  setPhase: (phase) => set({ phase, overlay: null, contextMenu: null, showDesktop: false }),
  toggle: (overlay) =>
    set((s) => ({
      overlay: s.overlay === overlay ? null : overlay,
      spotlight: "all",
      contextMenu: null,
      expose: null,
      showDesktop: false,
    })),
  toggleSpotlight: (mode) =>
    set((s) => ({
      overlay: s.overlay === "spotlight" && s.spotlight === mode ? null : "spotlight",
      spotlight: mode,
      contextMenu: null,
      expose: null,
      showDesktop: false,
    })),
  showAppWindows: (appId) => set({ overlay: "mission", expose: appId, contextMenu: null }),
  closeOverlay: () => set({ overlay: null, expose: null }),
  setSwitcher: (switcher) => set({ switcher }),
  openContextMenu: (e, items, dock) => {
    e.preventDefault();
    set({ contextMenu: { x: e.clientX, y: e.clientY, items, dock } });
  },
  closeContextMenu: () => set({ contextMenu: null }),
}));

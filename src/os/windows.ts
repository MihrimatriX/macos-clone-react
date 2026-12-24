import { useEffect, useEffectEvent } from "react";
import { create } from "zustand";
import { appForMime, getApp } from "./apps";
import { alert, useDialogs } from "./dialogs";
import { useFs } from "./fs";
import { notify } from "./notify";
import { type Rect, type Tile, tileRect } from "./screen";
import { useSettings } from "./settings";

export interface WinProps {
  fileId?: string;
  dirId?: string;
  pane?: string;
  /** Safari: the page or search a new window starts with. */
  url?: string;
  /** Phone and Contacts: the person to show. */
  contactId?: string;
  /** Safari: a Private Browsing window. */
  private?: boolean;
}

export interface Win {
  id: string;
  appId: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  /** Hidden with its app (Dock menu → Hide); shown again when the app is activated. */
  hidden?: boolean;
  maximized: boolean;
  /** Full screen in its own Space. */
  fullscreen?: boolean;
  /** The Space (desktop) the window lives on. */
  space: string;
  /** Frame before the window was tiled, restored when it is dragged out or "Return to Previous Size". */
  restore?: Rect | null;
  /** Unsaved changes; an app that sets this must handle the "save-and-close" command. */
  dirty: boolean;
  props: WinProps;
}

/** A Mission Control Space: an ordinary desktop, or the one a full-screen window gets to itself. */
export type Space = { id: string; kind: "desktop" } | { id: string; kind: "full"; winId: string };

interface WindowsState {
  wins: Win[];
  focusedId: string | null;
  topZ: number;
  spaces: Space[];
  /** The Space on screen. */
  space: string;
  /** The last desktop Space visited; new windows open there when a full-screen Space is showing. */
  desktop: string;
  open: (appId: string, props?: WinProps) => string;
  focus: (id: string) => void;
  close: (id: string) => void;
  requestClose: (id: string) => void;
  minimize: (id: string) => void;
  hide: (appId: string) => void;
  toggleMax: (id: string) => void;
  update: (id: string, patch: Partial<Win>) => void;
  quit: (appId: string) => void;
  cycle: (appId: string) => void;
  /** Hides every app except this one (⌥⌘H). */
  hideOthers: (appId: string) => void;
  showAll: () => void;
  /** Raises all of an app's windows above other apps, keeping their order (Window → Bring All to Front). */
  bringAllToFront: (appId: string) => void;
  toggleFullscreen: (id: string) => void;
  /** Sequoia tiling, Fill and Center; "restore" returns to the size before tiling. */
  tile: (id: string, tile: Tile | "restore") => void;
  addSpace: () => void;
  removeSpace: (id: string) => void;
  switchSpace: (id: string) => void;
  /** ⌃← / ⌃→ */
  stepSpace: (delta: number) => void;
  /** Moves a window to another desktop Space (Dock menu → Options → Assign To). */
  moveToSpace: (winId: string, spaceId: string) => void;
}

export const FIRST_SPACE = "desktop-1";

/** The frontmost window that is showing on the given Space. */
const topVisible = (wins: Win[], space?: string) =>
  wins
    .filter((w) => !w.minimized && !w.hidden && (!space || w.space === space))
    .reduce<Win | null>((top, w) => (top && top.z > w.z ? top : w), null)?.id ?? null;

export const useWindows = create<WindowsState>()((set, get) => {
  const patch = (id: string, change: Partial<Win>) =>
    set((s) => ({ wins: s.wins.map((w) => (w.id === id ? { ...w, ...change } : w)) }));

  return {
    wins: [],
    focusedId: null,
    topZ: 0,
    spaces: [{ id: FIRST_SPACE, kind: "desktop" }],
    space: FIRST_SPACE,
    desktop: FIRST_SPACE,

    open: (appId, props = {}) => {
      const app = getApp(appId);
      const existing = get().wins.find((w) => w.appId === appId);
      if (app.singleInstance && existing) {
        patch(existing.id, { props: { ...existing.props, ...props } });
        get().focus(existing.id);
        return existing.id;
      }
      const siblings = get().wins.filter((w) => w.appId === appId).length;
      const screenW = globalThis.innerWidth ?? 1440;
      const screenH = globalThis.innerHeight ?? 900;
      const w = Math.min(app.defaultSize.w, screenW - 40);
      const h = Math.min(app.defaultSize.h, screenH - 140);
      const win: Win = {
        id: crypto.randomUUID(),
        appId,
        title: app.name,
        x: Math.round((screenW - w) / 2) + siblings * 26,
        y: Math.max(36, Math.round((screenH - h) / 2.6)) + siblings * 26,
        w,
        h,
        z: get().topZ + 1,
        minimized: false,
        maximized: false,
        dirty: false,
        space: get().desktop,
        props,
      };
      // A window opened from a full-screen Space appears on the desktop it belongs to.
      const onFull = get().spaces.find((sp) => sp.id === get().space)?.kind === "full";
      set((s) => ({ wins: [...s.wins, win], focusedId: win.id, topZ: win.z, space: onFull ? s.desktop : s.space }));
      return win.id;
    },

    focus: (id) => {
      const z = get().topZ + 1;
      const target = get().wins.find((w) => w.id === id);
      const appId = target?.appId;
      // Bringing any window forward unhides the rest of its app, like macOS, and switches to its Space.
      if (target && target.space !== get().space) get().switchSpace(target.space);
      set((s) => ({
        topZ: z,
        focusedId: id,
        wins: s.wins.map((w) => {
          if (w.id === id) return { ...w, z, minimized: false, hidden: false };
          return w.appId === appId ? { ...w, hidden: false } : w;
        }),
      }));
    },

    close: (id) => {
      cancelDialogs(id);
      const full = get().spaces.find((sp) => sp.kind === "full" && sp.winId === id);
      set((s) => {
        const wins = s.wins.filter((w) => w.id !== id);
        const spaces = full ? s.spaces.filter((sp) => sp !== full) : s.spaces;
        const space = full && s.space === full.id ? s.desktop : s.space;
        return { wins, spaces, space, focusedId: topVisible(wins, space) };
      });
    },

    requestClose: (id) => {
      const win = get().wins.find((w) => w.id === id);
      if (!win?.dirty) return get().close(id);
      get().focus(id);
      // One question per window: a second ⌘W while it is up does nothing.
      if (useDialogs.getState().dialogs.some((d) => d.winId === id)) return;
      const name = win.title.replace(/ — Edited$/, "");
      alert(id, {
        title: `Do you want to save the changes made to the document “${name}”?`,
        message: "Your changes will be lost if you don’t save them.",
        buttons: [{ label: "Save", role: "default" }, { label: "Don’t Save" }, { label: "Cancel", role: "cancel" }],
      }).then(({ button }) => {
        if (button === 0) sendCommand(id, "save-and-close");
        else if (button === 1) get().close(id);
      });
    },

    minimize: (id) => {
      // A full-screen window cannot be minimised; macOS leaves full screen instead.
      if (get().wins.find((w) => w.id === id)?.fullscreen) return get().toggleFullscreen(id);
      set((s) => {
        const wins = s.wins.map((w) => (w.id === id ? { ...w, minimized: true } : w));
        return { wins, focusedId: topVisible(wins, s.space) };
      });
    },

    hide: (appId) =>
      set((s) => {
        const wins = s.wins.map((w) => (w.appId === appId ? { ...w, hidden: true } : w));
        return { wins, focusedId: topVisible(wins, s.space) };
      }),

    toggleMax: (id) => set((s) => ({ wins: s.wins.map((w) => (w.id === id ? { ...w, maximized: !w.maximized } : w)) })),

    toggleFullscreen: (id) => {
      const win = get().wins.find((w) => w.id === id);
      if (!win) return;
      if (win.fullscreen) {
        set((s) => ({
          spaces: s.spaces.filter((sp) => !(sp.kind === "full" && sp.winId === id)),
          wins: s.wins.map((w) => (w.id === id ? { ...w, fullscreen: false, space: s.desktop } : w)),
          space: s.desktop,
        }));
      } else {
        const space: Space = { id: `full-${id}`, kind: "full", winId: id };
        set((s) => {
          // The new Space goes right after the one the window came from, as in macOS.
          const at = s.spaces.findIndex((sp) => sp.id === win.space) + 1;
          const spaces = [...s.spaces.slice(0, at), space, ...s.spaces.slice(at)];
          const wins = s.wins.map((w) =>
            w.id === id ? { ...w, fullscreen: true, minimized: false, space: space.id } : w,
          );
          return { spaces, wins, space: space.id, focusedId: id };
        });
      }
    },

    tile: (id, tile) => {
      const win = get().wins.find((w) => w.id === id);
      if (!win) return;
      if (win.fullscreen) get().toggleFullscreen(id);
      if (tile === "restore") {
        if (win.restore) patch(id, { ...win.restore, restore: null, maximized: false });
        return;
      }
      const frame = tileRect(tile, { w: win.w, h: win.h }, useSettings.getState().tileMargins);
      const restore = tile === "center" ? null : (win.restore ?? { x: win.x, y: win.y, w: win.w, h: win.h });
      patch(id, { ...frame, restore, maximized: false });
    },

    addSpace: () =>
      set((s) => {
        const used = new Set(s.spaces.map((sp) => sp.id));
        let n = 1;
        while (used.has(`desktop-${n}`)) n++;
        return { spaces: [...s.spaces, { id: `desktop-${n}`, kind: "desktop" }] };
      }),

    removeSpace: (id) =>
      set((s) => {
        const desktops = s.spaces.filter((sp) => sp.kind === "desktop");
        const doomed = s.spaces.find((sp) => sp.id === id);
        if (!doomed || (doomed.kind === "desktop" && desktops.length < 2)) return s;
        if (doomed.kind === "full") {
          // Closing a full-screen Space in Mission Control takes its window out of full screen.
          const wins = s.wins.map((w) => (w.id === doomed.winId ? { ...w, fullscreen: false, space: s.desktop } : w));
          return { wins, spaces: s.spaces.filter((sp) => sp !== doomed), space: s.space === id ? s.desktop : s.space };
        }
        // Its windows move to the first remaining desktop, as macOS does.
        const heir = desktops.find((sp) => sp.id !== id)?.id ?? FIRST_SPACE;
        const wins = s.wins.map((w) => (w.space === id ? { ...w, space: heir } : w));
        const space = s.space === id ? heir : s.space;
        return {
          wins,
          spaces: s.spaces.filter((sp) => sp.id !== id),
          space,
          desktop: s.desktop === id ? heir : s.desktop,
        };
      }),

    switchSpace: (id) =>
      set((s) => {
        const target = s.spaces.find((sp) => sp.id === id);
        if (!target) return s;
        const focusedId = target.kind === "full" ? target.winId : topVisible(s.wins, id);
        return { space: id, desktop: target.kind === "desktop" ? id : s.desktop, focusedId };
      }),

    stepSpace: (delta) => {
      const { spaces, space } = get();
      const at = spaces.findIndex((sp) => sp.id === space);
      const next = spaces[Math.min(spaces.length - 1, Math.max(0, at + delta))];
      if (next && next.id !== space) get().switchSpace(next.id);
    },

    moveToSpace: (winId, spaceId) => {
      patch(winId, { space: spaceId });
      if (get().focusedId === winId && spaceId !== get().space) set({ focusedId: topVisible(get().wins, get().space) });
    },

    update: patch,

    quit: (appId) => {
      for (const w of get().wins.filter((win) => win.appId === appId)) get().requestClose(w.id);
    },

    hideOthers: (appId) =>
      set((s) => {
        const wins = s.wins.map((w) => (w.appId === appId ? w : { ...w, hidden: true }));
        return { wins, focusedId: topVisible(wins, s.space) };
      }),

    showAll: () => set((s) => ({ wins: s.wins.map((w) => ({ ...w, hidden: false })) })),

    bringAllToFront: (appId) =>
      set((s) => {
        let z = s.topZ;
        const raised = new Map(
          s.wins
            .filter((w) => w.appId === appId && !w.minimized)
            .sort((a, b) => a.z - b.z)
            .map((w) => [w.id, ++z]),
        );
        const wins = s.wins.map((w) => (raised.has(w.id) ? { ...w, z: raised.get(w.id) ?? w.z, hidden: false } : w));
        return { wins, topZ: z, focusedId: topVisible(wins, s.space) };
      }),

    cycle: (appId) => {
      const own = get().wins.filter((w) => w.appId === appId);
      if (own.length < 2) return;
      const bottom = own.reduce((low, w) => (w.z < low.z ? w : low));
      get().focus(bottom.id);
    },
  };
});

/** Resolves any sheets still up on a closing window as if they were cancelled. */
function cancelDialogs(winId: string) {
  const { dialogs, dismiss } = useDialogs.getState();
  for (const d of dialogs.filter((dialog) => dialog.winId === winId)) {
    dismiss(d.id);
    if (d.kind === "alert") d.resolve({ button: -1, suppressed: false });
    else d.resolve(null);
  }
}

/**
 * Opens a folder in Finder, launches an .app, or opens a file in the app registered for its type.
 * `withApp` is the Open With choice; it overrides the default app.
 */
export function openNode(id: string, withApp?: string) {
  const node = useFs.getState().nodes[id];
  const { open } = useWindows.getState();
  if (!node) return;
  if (withApp) open(withApp, node.kind === "dir" ? { dirId: id } : { fileId: id });
  else if (node.kind === "dir") open("finder", { dirId: id });
  else if (node.mime === "application/x-app") open(node.content);
  else {
    const app = appForMime(node.mime);
    if (app) open(app.id, { fileId: id });
    else notify("finder", "No application can open this file", node.name);
  }
}

export const activeAppId = (s: WindowsState) => s.wins.find((w) => w.id === s.focusedId)?.appId ?? "finder";

/** Menu commands that are not window-manager actions are forwarded to the focused window through this bus. */
const bus = new EventTarget();

export function sendCommand(winId: string, command: string) {
  bus.dispatchEvent(new CustomEvent(winId, { detail: command }));
}

export function useCommand(winId: string, handler: (command: string) => void) {
  const onCommand = useEffectEvent((command: string) => handler(command));
  useEffect(() => {
    const listener = (e: Event) => onCommand((e as CustomEvent<string>).detail);
    bus.addEventListener(winId, listener);
    return () => bus.removeEventListener(winId, listener);
  }, [winId]);
}

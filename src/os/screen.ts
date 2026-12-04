import { useSyncExternalStore } from "react";
import { useSettings } from "./settings";

/** Height of the menu bar; notched displays use a taller bar that matches the notch. */
export const MENU_H = 32;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const onResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

export const screenSize = () => ({ w: globalThis.innerWidth ?? 1440, h: globalThis.innerHeight ?? 900 });

/** Screen area not covered by the menu bar or a visible Dock; zoom and tiling fill this. */
export function workArea(): Rect {
  const { dock } = useSettings.getState();
  const { w: vw, h: vh } = screenSize();
  const gap = dock.autohide ? 0 : dock.size + 16;
  const side = dock.position === "bottom" ? 0 : gap;
  return {
    x: dock.position === "left" ? gap : 0,
    y: MENU_H,
    w: vw - side,
    h: vh - MENU_H - (dock.position === "bottom" ? gap : 0),
  };
}

/** workArea() that re-renders on resize and Dock changes. */
export function useWorkArea(): Rect {
  useSettings((s) => s.dock);
  useSyncExternalStore(onResize, () => globalThis.innerWidth);
  useSyncExternalStore(onResize, () => globalThis.innerHeight);
  return workArea();
}

export function useScreenSize() {
  const w = useSyncExternalStore(onResize, () => globalThis.innerWidth);
  const h = useSyncExternalStore(onResize, () => globalThis.innerHeight);
  return { w, h };
}

/** Sequoia window tiling layouts. */
export type Tile = "left" | "right" | "top" | "bottom" | "tl" | "tr" | "bl" | "br" | "fill" | "center";

/** Where a tile layout puts a window; `size` is only used by "center". */
export function tileRect(tile: Tile, size: { w: number; h: number }, margins: boolean, area = workArea()): Rect {
  const m = margins ? 8 : 0;
  const a = { x: area.x + m, y: area.y + m, w: area.w - 2 * m, h: area.h - 2 * m };
  const halfW = (a.w - m) / 2;
  const halfH = (a.h - m) / 2;
  const right = a.x + halfW + m;
  const lower = a.y + halfH + m;
  const round = (r: Rect): Rect => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
  switch (tile) {
    case "left":
      return round({ x: a.x, y: a.y, w: halfW, h: a.h });
    case "right":
      return round({ x: right, y: a.y, w: halfW, h: a.h });
    case "top":
      return round({ x: a.x, y: a.y, w: a.w, h: halfH });
    case "bottom":
      return round({ x: a.x, y: lower, w: a.w, h: halfH });
    case "tl":
      return round({ x: a.x, y: a.y, w: halfW, h: halfH });
    case "tr":
      return round({ x: right, y: a.y, w: halfW, h: halfH });
    case "bl":
      return round({ x: a.x, y: lower, w: halfW, h: halfH });
    case "br":
      return round({ x: right, y: lower, w: halfW, h: halfH });
    case "fill":
      return round(a);
    case "center": {
      const w = Math.min(size.w, area.w);
      const h = Math.min(size.h, area.h);
      return round({ x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h });
    }
  }
}

/** Which tile a window dragged to (x, y) would snap to: screen edges give halves, corners quarters. */
export function tileAt(x: number, y: number): Tile | null {
  const { w, h } = screenSize();
  const corner = 40;
  const left = x <= 2;
  const right = x >= w - 3;
  if ((left || right) && y < MENU_H + corner) return left ? "tl" : "tr";
  if ((left || right) && y > h - corner) return left ? "bl" : "br";
  if (left) return "left";
  if (right) return "right";
  if (y <= MENU_H - 8) return "fill";
  return null;
}

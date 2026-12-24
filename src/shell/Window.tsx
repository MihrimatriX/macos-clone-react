import { ChevronsLeftRight, Minus, X } from "lucide-react";
import { motion, type TargetAndTransition } from "motion/react";
import { type CSSProperties, Suspense, useRef, useState } from "react";
import { Rnd } from "react-rnd";
import { getApp } from "../os/apps";
import { MENU_H, type Rect, type Tile, tileAt, tileRect, useScreenSize, useWorkArea } from "../os/screen";
import { useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import { useWindows } from "../os/windows";
import { WindowDialogs } from "../ui/Dialogs";
import { TileMenu } from "./TileMenu";

export { MENU_H };

/** Pointer-downs on these never start a window drag. */
const INTERACTIVE = "button, input, select, textarea, a, [contenteditable], .no-drag";
const EASE = [0.32, 0.72, 0, 1] as const;

/** Where this window sits in the Mission Control grid and the Stage Manager strip; computed once by the layer. */
export interface WindowLayout {
  mission: { index: number; count: number } | null;
  /** Slot in the Stage Manager strip when another app is on stage. */
  strip: { slot: number; depth: number } | null;
  /** Spaces between this window's Space and the one on screen (negative = to the left). */
  spaceOffset: number;
}

function missionTransform(index: number, count: number, area: Rect, rect: Rect) {
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const top = 110; // room for the Spaces bar
  const cellW = area.w / cols;
  const cellH = (area.h - top) / rows;
  const scale = Math.min((cellW * 0.86) / rect.w, (cellH * 0.86) / rect.h, 1);
  const cx = area.x + cellW * ((index % cols) + 0.5);
  const cy = area.y + top + cellH * (Math.floor(index / cols) + 0.5);
  return { x: cx - (rect.x + rect.w / 2), y: cy - (rect.y + rect.h / 2), scale, opacity: 1 };
}

/** Stage Manager parks other apps as small tilted cards down the left edge, stacked per app. */
function stripTransform(slot: number, depth: number, rect: Rect) {
  const box = { w: 150, h: 104 };
  const scale = Math.min(box.w / rect.w, box.h / rect.h);
  const cx = 24 + box.w / 2 + depth * 6;
  const cy = MENU_H + 70 + slot * 140 + depth * 5;
  return {
    x: cx - (rect.x + rect.w / 2),
    y: cy - (rect.y + rect.h / 2),
    scale,
    opacity: depth > 2 ? 0 : 1,
  };
}

/**
 * Minimise animation. "Scale" shrinks into the Dock; "Genie" squeezes the window into a funnel towards the
 * Dock with an animated clip-path. The resting polygon overshoots the frame so shadows are never clipped.
 */
function minimizeTransform(rect: Rect, effect: "genie" | "scale", dock: "bottom" | "left" | "right") {
  const nav = document.querySelector("nav[aria-label=Dock]")?.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Minimised windows sit just before the Trash, at the far end of the Dock.
  const target =
    dock === "bottom"
      ? { x: (nav?.right ?? vw / 2) - 90, y: vh }
      : { x: dock === "left" ? 0 : vw, y: (nav?.bottom ?? vh / 2) - 90 };
  const dx = target.x - (rect.x + rect.w / 2);
  const dy = target.y - (rect.y + rect.h / 2);
  if (effect === "scale" || dock !== "bottom") return { x: dx, y: dy, scale: 0.06, opacity: 0 };
  // Funnel towards the Dock: the bottom edge narrows first, then the whole window drains into it.
  const along = Math.max(0, Math.min(100, ((target.x - rect.x) / rect.w) * 100));
  const funnel = (top: number, bottom: number) =>
    `polygon(${along - top}% -20%, ${along + top}% -20%, ${along + bottom}% 120%, ${along - bottom}% 120%)`;
  return {
    x: [0, dx * 0.15, dx],
    y: [0, dy * 0.35, dy],
    scaleY: [1, 0.85, 0.04],
    scaleX: [1, 0.9, 0.12],
    clipPath: [FULL_CLIP, funnel(70, 12), funnel(6, 4)],
    opacity: [1, 1, 0],
  };
}

const FULL_CLIP = "polygon(-20% -20%, 120% -20%, 120% 120%, -20% 120%)";

const setClipped = (id: string, clipped: boolean) =>
  document.querySelector(`.window[data-win="${id}"]`)?.toggleAttribute("data-clipped", clipped);

export function Window({ id, layout }: { id: string; layout: WindowLayout }) {
  const win = useWindows((s) => s.wins.find((w) => w.id === id));
  const active = useWindows((s) => s.focusedId === id);
  const mission = useSystem((s) => s.overlay === "mission");
  const showDesktop = useSystem((s) => s.showDesktop);
  const dockPosition = useSettings((s) => s.dock.position);
  const minimizeEffect = useSettings((s) => s.minimizeEffect);
  const edgeTiling = useSettings((s) => s.edgeTiling);
  const margins = useSettings((s) => s.tileMargins);
  const titleAction = useSettings((s) => s.titleBarDoubleClick);
  const area = useWorkArea();
  const screen = useScreenSize();
  const [snap, setSnap] = useState<Tile | null>(null);
  const [tileMenu, setTileMenu] = useState<DOMRect | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  if (!win) return null;

  const { focus, update, requestClose, minimize, toggleMax, toggleFullscreen, tile } = useWindows.getState();
  const app = getApp(win.appId);
  const full = { x: 0, y: 0, w: screen.w, h: screen.h };
  const rect: Rect = win.fullscreen ? full : win.maximized ? area : win;
  const preview = snap ? tileRect(snap, win, margins, area) : null;
  const inMission = mission && layout.mission !== null;
  const offSpace = layout.spaceOffset !== 0;

  let animate: TargetAndTransition = {
    x: 0,
    y: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    clipPath: FULL_CLIP,
  };
  let duration = 0.28;
  if (win.minimized) {
    animate = minimizeTransform(rect, minimizeEffect, dockPosition);
    duration = minimizeEffect === "genie" ? 0.55 : 0.4;
  } else if (offSpace) {
    // Other Spaces sit side by side off screen and slide in when switched to.
    animate = { ...animate, x: layout.spaceOffset * (screen.w + 40) };
    duration = 0.45;
  } else if (win.hidden || (mission && !inMission)) {
    animate = { ...animate, scale: 0.96, opacity: 0 };
  } else if (inMission && layout.mission) {
    animate = { ...animate, ...missionTransform(layout.mission.index, layout.mission.count, area, rect) };
  } else if (showDesktop) {
    // Show Desktop pushes every window off the nearest side, leaving a sliver showing.
    const left = rect.x + rect.w / 2 < screen.w / 2;
    animate = { ...animate, x: left ? -(rect.x + rect.w) + 24 : screen.w - rect.x - 24 };
  } else if (layout.strip) {
    animate = { ...animate, ...stripTransform(layout.strip.slot, layout.strip.depth, rect) };
    duration = 0.4;
  }

  const parked = layout.strip !== null && !inMission && !showDesktop;
  const inert = win.minimized || win.hidden || offSpace || (mission && !inMission) || showDesktop;
  const locked = win.maximized || win.fullscreen || mission || parked;

  const onTitleDoubleClick = () => {
    if (titleAction === "zoom") toggleMax(id);
    else if (titleAction === "fill") tile(id, win.restore ? "restore" : "fill");
    else if (titleAction === "minimize") minimize(id);
  };

  return (
    <>
      {preview && (
        <div
          className="glass pointer-events-none fixed rounded-[26px] transition-all duration-150"
          style={{ left: preview.x, top: preview.y, width: preview.w, height: preview.h, zIndex: win.z }}
        />
      )}
      <Rnd
        position={{ x: rect.x, y: rect.y }}
        size={{ width: rect.w, height: rect.h }}
        minWidth={app.minSize.w}
        minHeight={app.minSize.h}
        dragHandleClassName="titlebar"
        cancel={INTERACTIVE}
        disableDragging={locked}
        enableResizing={!locked}
        style={{
          zIndex: win.fullscreen && !mission ? 900 + (win.z % 50) : win.z,
          pointerEvents: inert ? "none" : "auto",
        }}
        onDragStart={() => {
          document.body.classList.add("dragging");
          // Dragging a tiled window out of its tile brings back its earlier size, centred on the pointer.
          if (win.restore) update(id, { w: win.restore.w, h: win.restore.h, restore: null });
        }}
        onResizeStart={() => document.body.classList.add("dragging")}
        onDrag={(e) => setSnap(edgeTiling && "clientX" in e ? tileAt(e.clientX, e.clientY) : null)}
        onDragStop={(_e, d) => {
          document.body.classList.remove("dragging");
          if (snap) tile(id, snap);
          else update(id, { x: d.x, y: Math.max(MENU_H, d.y) });
          setSnap(null);
        }}
        onResizeStop={(_e, _dir, el, _delta, pos) => {
          document.body.classList.remove("dragging");
          update(id, { w: el.offsetWidth, h: el.offsetHeight, ...pos, restore: null });
        }}
      >
        <motion.div
          className="window"
          data-win={id}
          data-active={active}
          data-fullscreen={win.fullscreen ?? false}
          data-unified={app.unified ?? false}
          initial={{ opacity: 0, scale: 0.92, clipPath: FULL_CLIP }}
          animate={animate}
          style={{ transformOrigin: win.minimized ? "50% 100%" : "50% 50%" }}
          transition={{ duration, ease: EASE }}
          // A clip-path makes the window a backdrop root, which would stop its sidebar's glass from blurring the
          // windows behind it, so the genie's clip only counts while it animates (see .window in index.css).
          // Clearing the style is not enough: motion writes it back on the next render.
          onAnimationStart={() => setClipped(id, true)}
          onAnimationComplete={() =>
            setClipped(id, useWindows.getState().wins.find((w) => w.id === id)?.minimized ?? false)
          }
          onDoubleClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest(".titlebar") && !target.closest(INTERACTIVE)) onTitleDoubleClick();
          }}
          onPointerDownCapture={(e) => {
            if (mission) {
              e.stopPropagation();
              useSystem.getState().closeOverlay();
            }
            if (parked) e.stopPropagation();
            if (showDesktop) useSystem.getState().setShowDesktop(false);
            if (!active || mission || parked) focus(id);
          }}
        >
          <div
            className={`traffic absolute z-20 flex gap-2 ${app.unified ? "top-[21px] left-[21px]" : "top-2 left-2.5"}`}
          >
            <button type="button" aria-label="Close" className="light bg-[#ff5f57]" onClick={() => requestClose(id)}>
              {win.dirty ? <span className="size-1.5 rounded-full bg-black/45" /> : <X />}
            </button>
            <button
              type="button"
              aria-label="Minimize"
              className="light bg-[#febc2e]"
              disabled={win.fullscreen}
              onClick={() => minimize(id)}
            >
              <Minus />
            </button>
            <span
              className="relative"
              onMouseEnter={(e) => {
                const anchor = e.currentTarget.getBoundingClientRect();
                hoverTimer.current = setTimeout(() => setTileMenu(anchor), 600);
              }}
              onMouseLeave={() => clearTimeout(hoverTimer.current)}
            >
              <button
                type="button"
                aria-label={win.fullscreen ? "Exit Full Screen" : "Enter Full Screen"}
                className="light bg-[#28c840]"
                // Option-click zooms instead of entering full screen, as on macOS.
                onClick={(e) => (e.altKey ? toggleMax(id) : toggleFullscreen(id))}
              >
                <ChevronsLeftRight className={win.fullscreen ? "-rotate-45" : "rotate-45"} />
              </button>
              {tileMenu && (
                <TileMenu
                  anchor={tileMenu}
                  fullscreen={win.fullscreen ?? false}
                  tiled={!!win.restore}
                  onClose={() => setTileMenu(null)}
                  onFullscreen={() => toggleFullscreen(id)}
                  onTile={(t) => tile(id, t)}
                />
              )}
            </span>
          </div>
          {!app.unified && (
            <div className="titlebar flex h-7 shrink-0 items-center justify-center px-20">
              <span className="truncate font-semibold text-[13px] text-muted">{win.title}</span>
            </div>
          )}
          <div
            className="relative min-h-0 flex-1"
            style={{ "--sheet-top": app.unified ? "52px" : "0px" } as CSSProperties}
          >
            <Suspense fallback={null}>
              <app.component win={win} />
            </Suspense>
            <WindowDialogs winId={id} appId={win.appId} />
          </div>
        </motion.div>
      </Rnd>
    </>
  );
}

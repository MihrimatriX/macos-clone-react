import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Tile } from "../os/screen";

/** A miniature screen with the tiled area filled in, as drawn in the Sequoia green-button menu. */
function Glyph({ tile }: { tile: Tile }) {
  const area: Record<string, string> = {
    left: "inset-y-0 left-0 w-1/2",
    right: "inset-y-0 right-0 w-1/2",
    top: "inset-x-0 top-0 h-1/2",
    bottom: "inset-x-0 bottom-0 h-1/2",
    tl: "top-0 left-0 size-1/2",
    tr: "top-0 right-0 size-1/2",
    bl: "bottom-0 left-0 size-1/2",
    br: "bottom-0 right-0 size-1/2",
    fill: "inset-0",
    center: "inset-[22%]",
  };
  return (
    <span className="relative block h-[18px] w-[26px] rounded-[3px] border-[1.5px] border-current p-px opacity-80">
      <span className={`absolute rounded-[1.5px] bg-current ${area[tile]}`} />
    </span>
  );
}

const LABELS: Record<Tile, string> = {
  left: "Left",
  right: "Right",
  top: "Top",
  bottom: "Bottom",
  tl: "Top Left",
  tr: "Top Right",
  bl: "Bottom Left",
  br: "Bottom Right",
  fill: "Fill",
  center: "Center",
};

interface Props {
  /** The green button; the menu hangs below it, outside the window so it is never clipped. */
  anchor: DOMRect;
  fullscreen: boolean;
  tiled: boolean;
  onClose: () => void;
  onFullscreen: () => void;
  onTile: (tile: Tile | "restore") => void;
}

/** The menu that appears when the pointer rests on the green button: full screen and window tiling. */
export function TileMenu({ anchor, fullscreen, tiled, onClose, onFullscreen, onTile }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [onClose]);

  const pick = (action: () => void) => () => {
    onClose();
    action();
  };
  const row = (tiles: Tile[]) => (
    <div className="flex gap-1">
      {tiles.map((t) => (
        <button
          key={t}
          type="button"
          title={LABELS[t]}
          aria-label={LABELS[t]}
          className="grid h-8 w-10 place-items-center rounded-[8px] text-fg hover:bg-accent hover:text-white"
          onClick={pick(() => onTile(t))}
        >
          <Glyph tile={t} />
        </button>
      ))}
    </div>
  );

  return createPortal(
    <motion.div
      ref={ref}
      role="menu"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.12 }}
      className="menu-panel fixed z-[3001] flex w-max flex-col gap-1 p-2 text-[12px]"
      style={{ left: anchor.left - 8, top: anchor.bottom + 4 }}
      onMouseLeave={onClose}
    >
      <button type="button" role="menuitem" className="menu-item rounded-[8px] px-2" onClick={pick(onFullscreen)}>
        {fullscreen ? "Exit Full Screen" : "Enter Full Screen"}
      </button>
      <hr className="mx-1 border-line" />
      <p className="px-2 text-[10px] font-semibold text-muted">Move &amp; Resize</p>
      {row(["left", "right", "top", "bottom"])}
      {row(["tl", "tr", "bl", "br"])}
      <hr className="mx-1 border-line" />
      <p className="px-2 text-[10px] font-semibold text-muted">Fill &amp; Arrange</p>
      {row(["fill", "center"])}
      {tiled && (
        <>
          <hr className="mx-1 border-line" />
          <button
            type="button"
            role="menuitem"
            className="menu-item rounded-[8px] px-2"
            onClick={pick(() => onTile("restore"))}
          >
            Return to Previous Size
          </button>
        </>
      )}
    </motion.div>,
    document.body,
  );
}

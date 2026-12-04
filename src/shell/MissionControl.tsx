import { Plus, X } from "lucide-react";
import { motion } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { getApp } from "../os/apps";
import { useIsDark, useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import { WALLPAPERS } from "../os/wallpapers";
import { type Space, useWindows } from "../os/windows";
import { AppIcon } from "../ui/AppIcon";

/** Names as Mission Control shows them: "Desktop 2", or the full-screen app's window title. */
export function spaceName(space: Space, spaces: Space[]) {
  if (space.kind === "full") {
    const win = useWindows.getState().wins.find((w) => w.id === space.winId);
    return win ? win.title : "Full Screen";
  }
  return `Desktop ${spaces.filter((sp) => sp.kind === "desktop").indexOf(space) + 1}`;
}

/** Thumbnail of a Space: its wallpaper with its windows drawn as small frames. */
function Thumb({ space, current }: { space: Space; current: boolean }) {
  const wallpaper = useSettings((s) => WALLPAPERS[s.wallpaper] ?? WALLPAPERS[0]);
  const dark = useIsDark();
  const wins = useWindows(useShallow((s) => s.wins.filter((w) => w.space === space.id && !w.minimized && !w.hidden)));
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const full = space.kind === "full" ? wins.find((w) => w.id === space.winId) : undefined;
  return (
    <span
      className={`relative block h-[68px] w-[110px] overflow-hidden rounded-[8px] shadow-[0_2px_10px_rgb(0_0_0/0.35)] ${
        current ? "ring-[3px] ring-white/90" : ""
      }`}
      style={{ background: dark ? wallpaper?.dark : wallpaper?.light }}
    >
      {full ? (
        <span className="absolute inset-0 grid place-items-center bg-[var(--window-solid)]">
          <span className="size-8">
            <AppIcon app={getApp(full.appId)} />
          </span>
        </span>
      ) : (
        wins
          .sort((a, b) => a.z - b.z)
          .map((w) => (
            <span
              key={w.id}
              className="absolute rounded-[2px] bg-[var(--window-solid)] shadow-[0_0_0_0.5px_rgb(0_0_0/0.3)]"
              style={{
                left: `${(w.x / vw) * 100}%`,
                top: `${(w.y / vh) * 100}%`,
                width: `${(w.w / vw) * 100}%`,
                height: `${(w.h / vh) * 100}%`,
              }}
            />
          ))
      )}
    </span>
  );
}

/** The Spaces bar along the top of Mission Control: switch, add and remove desktops. */
function SpacesBar() {
  const spaces = useWindows((s) => s.spaces);
  const current = useWindows((s) => s.space);
  const { switchSpace, addSpace, removeSpace } = useWindows.getState();
  const close = useSystem((s) => s.closeOverlay);
  const desktops = spaces.filter((sp) => sp.kind === "desktop").length;

  return (
    <motion.div
      initial={{ y: -40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.25 }}
      className="absolute inset-x-0 top-8 z-[6] flex items-start justify-center gap-4 px-6"
    >
      {spaces.map((space) => (
        <div key={space.id} className="group relative flex flex-col items-center gap-1.5">
          <button
            type="button"
            aria-label={spaceName(space, spaces)}
            onClick={() => {
              switchSpace(space.id);
              close();
            }}
          >
            <Thumb space={space} current={space.id === current} />
          </button>
          <span className="max-w-[110px] truncate text-white text-xs [text-shadow:0_1px_2px_rgb(0_0_0/0.5)]">
            {spaceName(space, spaces)}
          </span>
          {(space.kind === "full" || desktops > 1) && (
            <button
              type="button"
              aria-label={`Close ${spaceName(space, spaces)}`}
              className="absolute -top-2 -left-2 hidden size-5 place-items-center rounded-full bg-zinc-600 text-white shadow group-hover:grid"
              onClick={() => removeSpace(space.id)}
            >
              <X size={12} strokeWidth={3} />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        aria-label="Add Desktop"
        className="glass grid h-[68px] w-[52px] place-items-center rounded-[8px] text-white"
        onClick={addSpace}
      >
        <Plus size={22} />
      </button>
    </motion.div>
  );
}

/**
 * Backdrop and Spaces bar only: the live windows lay themselves out in a grid (see missionTransform in
 * Window.tsx), so Mission Control shows real content instead of screenshots.
 */
export function MissionControl() {
  const active = useSystem((s) => s.overlay === "mission");
  const close = useSystem((s) => s.closeOverlay);
  const expose = useSystem((s) => s.expose);
  if (!active) return null;
  return (
    <>
      <motion.button
        type="button"
        aria-label="Close Mission Control"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="absolute inset-0 z-[5] cursor-default bg-black/40 backdrop-blur-md"
        onClick={close}
      />
      {expose ? (
        <span className="absolute top-10 left-1/2 z-[6] -translate-x-1/2 text-sm text-white/80">
          {getApp(expose).name}
        </span>
      ) : (
        <SpacesBar />
      )}
    </>
  );
}

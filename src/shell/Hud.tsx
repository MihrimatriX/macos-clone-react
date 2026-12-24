import { Sun, SunDim, Volume1, Volume2, VolumeX } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useHud } from "../os/hud";
import { useMusic } from "../os/music";
import { useSettings } from "../os/settings";

/** The level readout for the volume and brightness keys, a glass capsule under the menu bar's right end. */
export function Hud() {
  const kind = useHud((s) => s.kind);
  const volume = useMusic((s) => s.volume);
  const brightness = useSettings((s) => s.brightness);
  const level = kind === "volume" ? volume : (brightness - 0.3) / 0.7;
  const [Low, High] = kind === "volume" ? [volume === 0 ? VolumeX : Volume1, Volume2] : [SunDim, Sun];
  return (
    <AnimatePresence>
      {kind && (
        <motion.div
          role="status"
          aria-label={`${kind === "volume" ? "Volume" : "Brightness"} ${Math.round(level * 100)}%`}
          initial={{ opacity: 0, y: -14, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
          className="glass-thick pointer-events-none fixed top-10 right-3 z-[2700] flex w-[290px] flex-col gap-1.5 rounded-[24px] px-4 pt-2.5 pb-3"
        >
          <b className="font-semibold text-xs">{kind === "volume" ? "Built-in Speakers" : "Display"}</b>
          <span className="flex items-center gap-2.5">
            <Low size={15} />
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/15 dark:bg-white/20">
              <span
                className="block h-full rounded-full bg-black/75 transition-[width] duration-150 dark:bg-white"
                style={{ width: `${level * 100}%` }}
              />
            </span>
            <High size={16} />
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

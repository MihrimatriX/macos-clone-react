import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { type HotCorner, type HotCornerAction, useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import { activeAppId, useWindows } from "../os/windows";

/** How long the pointer must rest in a corner; macOS uses a short delay so passing through does nothing. */
const DWELL_MS = 250;

export function runHotCorner(action: HotCornerAction) {
  const system = useSystem.getState();
  switch (action) {
    case "mission":
      return system.toggle("mission");
    case "app-windows":
      return system.showAppWindows(activeAppId(useWindows.getState()));
    case "desktop":
      return system.setShowDesktop(!system.showDesktop);
    case "notifications":
      return system.toggle("notifications");
    case "launchpad":
      return system.toggle("launchpad");
    case "screensaver":
      return system.setScreensaver(true);
    case "display-sleep":
      return system.setPhase("sleep");
    case "lock":
      return system.setPhase("login");
  }
}

const PLACE: Record<HotCorner, string> = {
  tl: "top-0 left-0",
  tr: "top-0 right-0",
  bl: "bottom-0 left-0",
  br: "bottom-0 right-0",
};

/** Invisible 4px squares in the screen corners that trigger the actions chosen in Desktop & Dock settings. */
export function HotCorners() {
  const corners = useSettings((s) => s.hotCorners);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (Object.keys(PLACE) as HotCorner[])
    .filter((c) => corners[c] !== "none")
    .map((c) => (
      <div
        key={c}
        aria-hidden="true"
        className={`fixed z-[4000] size-1 ${PLACE[c]}`}
        onMouseEnter={() => {
          timer.current = setTimeout(() => runHotCorner(corners[c]), DWELL_MS);
        }}
        onMouseLeave={() => clearTimeout(timer.current)}
      />
    ));
}

const BLOBS = ["#ff5f6d", "#ffc371", "#4facfe", "#43e97b", "#a18cd1"];

/** A drifting, softly glowing screen saver with the time; any key or pointer movement ends it. */
export function ScreenSaver() {
  const on = useSystem((s) => s.screensaver);
  const after = useSettings((s) => s.screenSaverAfter);
  const [now, setNow] = useState(() => new Date());

  // Lock Screen settings: start after a period without input.
  useEffect(() => {
    if (!after) return;
    let last = Date.now();
    const active = () => {
      last = Date.now();
    };
    const events = ["pointermove", "keydown", "pointerdown", "wheel"] as const;
    for (const name of events) window.addEventListener(name, active, { passive: true });
    const timer = setInterval(() => {
      const system = useSystem.getState();
      if (system.phase === "desktop" && !system.screensaver && Date.now() - last >= after * 60_000)
        system.setScreensaver(true);
    }, 5000);
    return () => {
      clearInterval(timer);
      for (const name of events) window.removeEventListener(name, active);
    };
  }, [after]);

  useEffect(() => {
    if (!on) return;
    const stop = () => {
      useSystem.getState().setScreensaver(false);
      // "Require password after screen saver begins".
      if (useSettings.getState().requirePassword) useSystem.getState().setPhase("login");
    };
    const timer = setInterval(() => setNow(new Date()), 1000);
    // Ignore the movement that triggered it (a hot corner) for a moment.
    const arm = setTimeout(() => {
      window.addEventListener("pointermove", stop, { once: true });
      window.addEventListener("keydown", stop, { once: true });
    }, 800);
    return () => {
      clearInterval(timer);
      clearTimeout(arm);
      window.removeEventListener("pointermove", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [on]);
  if (!on) return null;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 1.2 }}
      className="fixed inset-0 z-[8000] cursor-none overflow-hidden bg-black"
    >
      {BLOBS.map((color, i) => (
        <motion.span
          key={color}
          className="absolute size-[40vmax] rounded-full opacity-60 blur-[90px]"
          style={{ background: color, left: `${(i * 23) % 80}%`, top: `${(i * 37) % 70}%` }}
          animate={{ x: ["-10vw", "15vw", "-5vw"], y: ["5vh", "-12vh", "8vh"], scale: [1, 1.3, 0.9] }}
          transition={{
            duration: 18 + i * 4,
            repeat: Number.POSITIVE_INFINITY,
            repeatType: "mirror",
            ease: "easeInOut",
          }}
        />
      ))}
      <p className="absolute bottom-[12vh] left-1/2 -translate-x-1/2 font-bold text-[9vw] text-white/80 tracking-tight tabular-nums">
        {now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
      </p>
    </motion.div>
  );
}

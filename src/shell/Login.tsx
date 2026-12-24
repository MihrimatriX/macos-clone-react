import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { activateApp } from "../os/hotkeys";
import { hourStyle, LOCALE } from "../os/locale";
import { useIsDark, useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import { WALLPAPERS } from "../os/wallpapers";
import { useWindows } from "../os/windows";
import { Avatar } from "../ui/Avatar";

export function Login() {
  const userName = useSettings((s) => s.userName);
  const wallpaper = useSettings((s) => WALLPAPERS[s.wallpaper] ?? WALLPAPERS[0]);
  const dark = useIsDark();
  const h24 = useSettings((s) => s.clock24h);
  const setPhase = useSystem((s) => s.setPhase);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const time = now
    .toLocaleTimeString(LOCALE, { hour: hourStyle(h24), minute: "2-digit", hour12: !h24 })
    .replace(/\s*[ap]m$/i, "");
  return (
    <div
      className="fixed inset-0 overflow-hidden text-white"
      style={{ background: dark ? wallpaper?.dark : wallpaper?.light }}
    >
      <div className="relative flex h-full flex-col items-center justify-between pt-[9vh] pb-[7vh] [text-shadow:0_1px_4px_rgb(0_0_0/0.3)]">
        <div className="text-center">
          <p className="font-semibold text-[22px] text-white/90">
            {now.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" })}
          </p>
          <p className="lock-clock" data-time={time}>
            {time}
          </p>
        </div>
        <form
          className="flex flex-col items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setPhase("desktop");
            const { loginItems, reopen, set } = useSettings.getState();
            // Windows saved by Restart / Log Out with "Reopen windows" come back where they were.
            const wm = useWindows.getState();
            for (const saved of reopen) {
              const id = wm.open(saved.appId, saved.props);
              wm.update(id, { x: saved.x, y: saved.y, w: saved.w, h: saved.h });
            }
            if (reopen.length) set({ reopen: [] });
            for (const appId of loginItems) activateApp(appId);
          }}
        >
          <Avatar size={56} />
          <p className="font-semibold text-[15px]">{userName}</p>
          <div className="relative">
            <input
              // biome-ignore lint/a11y/noAutofocus: the password field is the only control on this screen
              autoFocus
              type="password"
              aria-label="Password"
              placeholder="Enter Password"
              className="glass w-52 rounded-full px-4 py-1.5 text-white outline-none placeholder:text-white/70"
            />
            <button
              type="submit"
              aria-label="Log in"
              className="absolute top-1.5 right-1.5 rounded-full bg-white/30 p-0.5"
            >
              <ArrowRight size={16} />
            </button>
          </div>
          <p className="text-white/70 text-xs">Any password works — press Enter</p>
        </form>
      </div>
    </div>
  );
}

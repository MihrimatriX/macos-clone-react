import { useEffect, useSyncExternalStore } from "react";
import { useShallow } from "zustand/react/shallow";
import { useReminders } from "./apps/calendar/store";
import { useReminderAlerts } from "./apps/reminders/store";
import { useAlarms } from "./apps/store/clockStore";
import { useClipboardHistory } from "./os/clipboard";
import { useHotkeys } from "./os/hotkeys";
import { useIconLook, useIsDark, useSettings } from "./os/settings";
import { useSystem } from "./os/system";
import { useCountdownAlert } from "./os/timer";
import { WALLPAPERS } from "./os/wallpapers";
import { useWindows } from "./os/windows";
import { AppSwitcher } from "./shell/AppSwitcher";
import { Boot, Dark } from "./shell/Boot";
import { CallHud } from "./shell/CallHud";
import { ContextMenu } from "./shell/ContextMenu";
import { ControlCenter } from "./shell/ControlCenter";
import { CustomizeFolder } from "./shell/CustomizeFolder";
import { Desktop } from "./shell/Desktop";
import { Dock } from "./shell/Dock";
import { ForceQuit } from "./shell/ForceQuit";
import { HotCorners, ScreenSaver } from "./shell/HotCorners";
import { Hud } from "./shell/Hud";
import { Login } from "./shell/Login";
import { MenuBar } from "./shell/MenuBar";
import { MissionControl } from "./shell/MissionControl";
import { NotificationCenter, Toasts } from "./shell/Notifications";
import { QuickLook } from "./shell/QuickLook";
import { Spotlight } from "./shell/spotlight/Spotlight";
import { Window } from "./shell/Window";
import { ScreenDialogs } from "./ui/Dialogs";

/** Camera housing of notched MacBooks. It is hardware, so it sits above every screen and phase. */
function Notch() {
  return (
    <div
      aria-hidden="true"
      className="notch pointer-events-none fixed top-0 left-1/2 z-[9999] h-8 w-[196px] -translate-x-1/2 rounded-b-[12px] bg-black"
    >
      {/* Camera lens: a dark glass disc with a faint violet reflection, set in a slightly lighter ring. */}
      <span className="absolute top-1/2 left-1/2 size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_35%_30%,#4b5a8a_0%,#151a2c_45%,#05060a_75%)] shadow-[0_0_0_1.5px_#16161b]" />
    </div>
  );
}

/**
 * Lays out every window at once: which Space it is on relative to the one showing, its cell in the
 * Mission Control grid, and its card in the Stage Manager strip.
 */
function WindowLayer() {
  const wins = useWindows(
    useShallow((s) => s.wins.map((w) => `${w.id}|${w.appId}|${w.space}|${w.z}|${w.minimized}|${w.hidden ?? false}`)),
  );
  const spaces = useWindows((s) => s.spaces);
  const space = useWindows((s) => s.space);
  const focusedId = useWindows((s) => s.focusedId);
  const expose = useSystem((s) => s.expose);
  const stage = useSettings((s) => s.stageManager);
  const order = spaces.map((sp) => sp.id);

  const parsed = wins.map((key) => {
    const [id = "", appId = "", winSpace = "", z = "0", minimized, hidden] = key.split("|");
    return { id, appId, space: winSpace, z: Number(z), shown: minimized !== "true" && hidden !== "true" };
  });
  const here = parsed.filter((w) => w.shown && w.space === space);
  const missionIds = here.filter((w) => !expose || w.appId === expose).map((w) => w.id);
  // Stage Manager: the focused app is on stage, the others are listed by how recently they were used.
  const stageApp = here.find((w) => w.id === focusedId)?.appId ?? [...here].sort((a, b) => b.z - a.z)[0]?.appId;
  const stripApps = [...new Set([...here].sort((a, b) => b.z - a.z).map((w) => w.appId))].filter((a) => a !== stageApp);

  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {parsed.map((w) => {
        const missionIndex = missionIds.indexOf(w.id);
        const slot = stripApps.indexOf(w.appId);
        const depth = here.filter((o) => o.appId === w.appId && o.z > w.z).length;
        return (
          <Window
            key={w.id}
            id={w.id}
            layout={{
              mission: missionIndex < 0 ? null : { index: missionIndex, count: missionIds.length },
              strip: stage && slot >= 0 && slot < 6 && w.space === space ? { slot, depth } : null,
              spaceOffset: order.indexOf(w.space) - order.indexOf(space),
            }}
          />
        );
      })}
    </div>
  );
}

const onResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

function Session() {
  const phase = useSystem((s) => s.phase);
  if (phase === "boot") return <Boot />;
  if (phase === "login") return <Login />;
  if (phase === "off" || phase === "sleep") return <Dark phase={phase} />;
  return (
    <>
      <Desktop />
      <MissionControl />
      <WindowLayer />
      <MenuBar />
      <Dock />
      <Spotlight />
      <ControlCenter />
      <NotificationCenter />
      <Toasts />
      <CallHud />
      <Hud />
      <ForceQuit />
      <CustomizeFolder />
      <AppSwitcher />
      <QuickLook />
      <HotCorners />
      <ScreenSaver />
      <ScreenDialogs />
      <ContextMenu />
    </>
  );
}

/** Publishes the Appearance settings to CSS, as attributes and variables on the root element. */
function useTheme(dark: boolean) {
  const { accent, iconTint, folderColor, highlight, glass, sidebarSize, scrollBars, tintWindows } = useSettings();
  const wallpaper = useSettings((s) => WALLPAPERS[s.wallpaper] ?? WALLPAPERS[0]);
  const icons = useIconLook();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    Object.assign(root.dataset, { icons, glass, sidebar: sidebarSize, scrollbars: scrollBars });
    const vars: Record<string, string> = {
      "--accent": accent,
      "--icon-tint": iconTint || accent,
      // Tinted icons colour the folders too.
      "--folder": icons.startsWith("tinted") ? iconTint || accent : folderColor,
      "--highlight-color": highlight || accent,
      "--wall": tintWindows ? (wallpaper?.tint ?? "") : "",
    };
    for (const [name, value] of Object.entries(vars)) {
      if (value) root.style.setProperty(name, value);
      else root.style.removeProperty(name);
    }
  }, [dark, icons, glass, sidebarSize, scrollBars, accent, iconTint, folderColor, highlight, tintWindows, wallpaper]);
}

export function App() {
  const dark = useIsDark();
  const brightness = useSettings((s) => s.brightness);
  const nightShift = useSettings((s) => (s.nightShift ? s.nightShiftWarmth : 0));
  const narrow = useSyncExternalStore(onResize, () => window.innerWidth < 1024);
  useHotkeys();
  useReminders();
  useReminderAlerts();
  useAlarms();
  useCountdownAlert();
  useClipboardHistory();
  useTheme(dark);

  return (
    <div
      // Notched displays round their top corners.
      className="fixed inset-0 overflow-hidden rounded-t-[12px]"
      style={{
        filter:
          [
            brightness < 1 ? `brightness(${brightness})` : "",
            // Night Shift: a warm tint, stronger toward "More Warm".
            nightShift
              ? `sepia(${0.15 + nightShift * 0.35}) saturate(${1.05 + nightShift * 0.25}) hue-rotate(-12deg)`
              : "",
          ]
            .join(" ")
            .trim() || undefined,
      }}
    >
      <Session />
      <Notch />
      {narrow && (
        <div className="fixed inset-x-0 bottom-0 z-[5000] bg-amber-400 py-1 text-center text-black text-xs">
          Best experienced on a desktop screen (1024px or wider).
        </div>
      )}
    </div>
  );
}

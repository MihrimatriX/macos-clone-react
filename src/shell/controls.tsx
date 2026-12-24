import {
  AppWindow,
  BatteryMedium,
  BellOff,
  Bluetooth,
  Calculator,
  Camera,
  Check,
  GalleryVerticalEnd,
  Headphones,
  Images,
  Keyboard,
  Laptop,
  LayoutGrid,
  Lock,
  type LucideIcon,
  Maximize,
  Monitor,
  MonitorPlay,
  Moon,
  Mouse,
  Music,
  NotebookPen,
  PanelBottomClose,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
  Speaker,
  SquarePen,
  Sun,
  Sunset,
  Timer,
  Volume,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { type ComponentType, type ReactNode, useSyncExternalStore } from "react";
import { useJournal } from "../apps/journal/store";
import { useNotes } from "../apps/notes/store";
import { useBattery } from "../os/battery";
import { DEVICES, type DeviceKind, NETWORKS } from "../os/devices";
import { useFs } from "../os/fs";
import { activateApp } from "../os/hotkeys";
import { useMusic } from "../os/music";
import { type ControlSize, useIsDark, useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import { formatLeft, startCountdown, stopCountdown, useCountdown, useNow } from "../os/timer";
import { WALLPAPERS } from "../os/wallpapers";
import { useWindows } from "../os/windows";
import { Slider } from "../ui/Slider";

/*
 * Every control the system offers. Control Center lays them out as modules, its gallery lists them, and any
 * of them can sit in the menu bar; all three read this registry.
 */

export const CONTROL_CATEGORIES = ["Connectivity", "Display & Sound", "Focus", "Desktop", "Utilities"] as const;

export interface ControlDef {
  id: string;
  name: string;
  icon: LucideIcon;
  category: (typeof CONTROL_CATEGORIES)[number];
  sizes: ControlSize[];
  /** Current state; controls without one are plain buttons. */
  useStatus?: () => { on: boolean; detail?: string; icon?: LucideIcon };
  run?: () => void;
  /** Running it opens something, so Control Center gets out of the way. */
  opens?: boolean;
  /** Fill while on; the accent colour by default. */
  tint?: string;
  /** Draws the whole module (sliders, Now Playing). */
  Body?: ComponentType<{ size: ControlSize }>;
  /** More options, shown inside Control Center or under the menu bar item. */
  Detail?: ComponentType;
}

const settings = () => useSettings.getState();
const openPane = (pane: string) => {
  useSystem.getState().closeOverlay();
  useWindows.getState().open("settings", { pane });
};

// ---------- Pieces shared by the detail panels ----------

function Panel({
  title,
  toggle,
  children,
  pane,
}: {
  title: string;
  toggle?: { on: boolean; set: (on: boolean) => void };
  children?: ReactNode;
  pane?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-7 items-center justify-between px-2">
        <b className="font-semibold">{title}</b>
        {toggle && (
          <input
            type="checkbox"
            className="switch"
            aria-label={title}
            checked={toggle.on}
            onChange={(e) => toggle.set(e.target.checked)}
          />
        )}
      </div>
      {children}
      {pane && (
        <>
          <hr className="mx-2 my-0.5 border-line" />
          <button
            type="button"
            className="rounded-[9px] px-2 py-1 text-left hover:bg-hover"
            onClick={() => openPane(pane)}
          >
            {pane} Settings…
          </button>
        </>
      )}
    </div>
  );
}

function Choice({
  icon: Icon,
  label,
  detail,
  on,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  detail?: ReactNode;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className="flex items-center gap-2.5 rounded-[9px] px-2 py-1 text-left hover:bg-hover"
      onClick={onClick}
    >
      <span
        className={`grid size-[26px] place-items-center rounded-full ${on ? "bg-accent text-white" : "bg-selected"}`}
      >
        <Icon size={14} strokeWidth={2.25} />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {detail && <span className="text-muted text-xs">{detail}</span>}
    </button>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <p className="px-2 pt-1 font-semibold text-[11px] text-muted">{children}</p>
);

function WifiDetail() {
  const wifi = useSettings((s) => s.wifi);
  const current = useSettings((s) => s.wifiNetwork);
  const set = useSettings((s) => s.set);
  const others = NETWORKS.filter((n) => n.name !== current);
  return (
    <Panel title="Wi-Fi" toggle={{ on: wifi, set: (on) => set({ wifi: on }) }} pane="Wi-Fi">
      {wifi && (
        <>
          <Heading>Known Network</Heading>
          <Choice icon={Wifi} label={current} detail={<Lock size={11} />} on onClick={() => undefined} />
          <Heading>Other Networks</Heading>
          {others.map((n) => (
            <Choice
              key={n.name}
              icon={Wifi}
              label={n.name}
              detail={n.secure && <Lock size={11} />}
              on={false}
              onClick={() => set({ wifiNetwork: n.name })}
            />
          ))}
        </>
      )}
    </Panel>
  );
}

const DEVICE_ICONS: Record<DeviceKind, LucideIcon> = {
  Keyboard,
  Mouse,
  Headphones,
  Speaker,
};

const toggleDevice = (name: string) => {
  const { btConnected, set } = settings();
  set({ btConnected: btConnected.includes(name) ? btConnected.filter((n) => n !== name) : [...btConnected, name] });
};

function BluetoothDetail() {
  const on = useSettings((s) => s.bluetooth);
  const connected = useSettings((s) => s.btConnected);
  return (
    <Panel title="Bluetooth" toggle={{ on, set: (v) => settings().set({ bluetooth: v }) }} pane="Bluetooth">
      {on && (
        <>
          <Heading>Devices</Heading>
          {DEVICES.map((d) => (
            <Choice
              key={d.name}
              icon={DEVICE_ICONS[d.kind]}
              label={d.name}
              detail={connected.includes(d.name) ? `${d.battery}%` : undefined}
              on={connected.includes(d.name)}
              onClick={() => toggleDevice(d.name)}
            />
          ))}
        </>
      )}
    </Panel>
  );
}

const volumeIcon = (v: number) => (v === 0 ? VolumeX : v < 0.34 ? Volume : v < 0.67 ? Volume1 : Volume2);

function SoundDetail() {
  const volume = useMusic((s) => s.volume);
  const connected = useSettings((s) => s.btConnected);
  const outputs = DEVICES.filter((d) => d.kind === "Headphones" || d.kind === "Speaker");
  const active = outputs.find((d) => connected.includes(d.name))?.name;
  /** One output at a time: choosing a speaker disconnects the others. */
  const choose = (name: string | null) => {
    const rest = connected.filter((n) => !outputs.some((d) => d.name === n));
    settings().set({ btConnected: name ? [...rest, name] : rest });
  };
  return (
    <Panel title="Sound" pane="Sound">
      <div className="px-2 pb-1">
        <Slider label="Volume" className="w-full" value={volume} onChange={useMusic.getState().setVolume} />
      </div>
      <Heading>Output</Heading>
      <Choice icon={Laptop} label="Built-in Speakers" on={!active} onClick={() => choose(null)} />
      {outputs.map((d) => (
        <Choice
          key={d.name}
          icon={DEVICE_ICONS[d.kind]}
          label={d.name}
          on={active === d.name}
          onClick={() => choose(d.name)}
        />
      ))}
    </Panel>
  );
}

function DisplayDetail() {
  const { brightness, nightShift, set } = useSettings();
  const dark = useIsDark();
  return (
    <Panel title="Display" pane="Displays">
      <div className="px-2 pb-1">
        <Slider
          label="Brightness"
          className="w-full"
          min={0.3}
          value={brightness}
          onChange={(v) => set({ brightness: v })}
        />
      </div>
      <Choice icon={Moon} label="Dark Mode" on={dark} onClick={() => set({ appearance: dark ? "light" : "dark" })} />
      <Choice icon={Sunset} label="Night Shift" on={nightShift} onClick={() => set({ nightShift: !nightShift })} />
    </Panel>
  );
}

function FocusDetail() {
  const focus = useSettings((s) => s.focus);
  return (
    <Panel title="Focus" pane="Focus">
      <Choice icon={Moon} label="Do Not Disturb" on={focus} onClick={() => settings().set({ focus: !focus })} />
    </Panel>
  );
}

function BatteryDetail() {
  const battery = useBattery();
  const percent = useSettings((s) => s.batteryPercent);
  if (!battery)
    return <Panel title="Battery">{<p className="px-2 text-muted">Not available in this browser</p>}</Panel>;
  return (
    <Panel title="Battery">
      <p className="flex justify-between px-2">
        <span className="text-muted">Level</span>
        {Math.round(battery.level * 100)}%
      </p>
      <p className="flex justify-between px-2">
        <span className="text-muted">Power Source</span>
        {battery.charging ? "Power Adapter" : "Battery"}
      </p>
      <hr className="mx-2 my-0.5 border-line" />
      <button
        type="button"
        className="flex items-center justify-between rounded-[9px] px-2 py-1 text-left hover:bg-hover"
        onClick={() => settings().set({ batteryPercent: !percent })}
      >
        Show Percentage {percent && <Check size={13} />}
      </button>
    </Panel>
  );
}

/** What Music is playing, or would play next. */
export function useTrack() {
  const id = useMusic((s) => s.queue[s.index]);
  const name = useFs((s) => (id ? s.nodes[id]?.name : undefined));
  return name?.replace(/\.[^.]+$/, "");
}

const Artwork = ({ size }: { size: number }) => (
  <span
    className="grid shrink-0 place-items-center rounded-[22%] bg-gradient-to-br from-rose-400 to-fuchsia-600 text-white shadow"
    style={{ width: size, height: size }}
  >
    <Music size={size * 0.44} />
  </span>
);

function Transport({ size }: { size: number }) {
  const playing = useMusic((s) => s.playing);
  const { toggle, skip } = useMusic.getState();
  return (
    <span className="flex items-center justify-center gap-3.5">
      <button type="button" aria-label="Previous track" onClick={() => skip(-1)}>
        <SkipBack size={size} fill="currentColor" />
      </button>
      <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>
        {playing ? <Pause size={size * 1.35} fill="currentColor" /> : <Play size={size * 1.35} fill="currentColor" />}
      </button>
      <button type="button" aria-label="Next track" onClick={() => skip(1)}>
        <SkipForward size={size} fill="currentColor" />
      </button>
    </span>
  );
}

function NowPlayingDetail() {
  const track = useTrack();
  const { time, duration, seek } = useMusic();
  return (
    <div className="flex flex-col gap-2.5 p-1.5">
      <button
        type="button"
        className="flex items-center gap-3 text-left"
        onClick={() => {
          useSystem.getState().closeOverlay();
          activateApp("music");
        }}
      >
        <Artwork size={52} />
        <span className="min-w-0">
          <b className="block truncate font-semibold text-[14px]">{track ?? "Not Playing"}</b>
          <span className="text-muted text-xs">Music</span>
        </span>
      </button>
      {duration > 0 && (
        <div className="flex items-center gap-2 text-[10px] text-muted tabular-nums">
          {formatLeft(time * 1000)}
          <Slider label="Position" className="flex-1" max={duration} value={Math.min(time, duration)} onChange={seek} />
          {formatLeft((duration - time) * 1000)}
        </div>
      )}
      <Transport size={18} />
    </div>
  );
}

function NowPlayingBody({ size }: { size: ControlSize }) {
  const track = useTrack();
  if (size === "2x2")
    return (
      <div className="flex size-full flex-col justify-between p-3.5">
        <div className="flex items-start gap-2.5">
          <Artwork size={42} />
          <b className="line-clamp-2 min-w-0 pt-0.5 font-semibold text-xs">{track ?? "Not Playing"}</b>
        </div>
        <Transport size={17} />
      </div>
    );
  return (
    <div className="flex size-full items-center gap-3 px-3">
      <Artwork size={40} />
      <b className="min-w-0 flex-1 truncate font-semibold text-xs">{track ?? "Not Playing"}</b>
      <Transport size={15} />
    </div>
  );
}

function TimerDetail() {
  const current = useCountdown((s) => s.current);
  const now = useNow(current !== null);
  return (
    <Panel title="Timer">
      {current ? (
        <>
          <p className="py-1 text-center font-light text-[34px] tabular-nums">{formatLeft(current.endsAt - now)}</p>
          <button type="button" className="btn mx-2" onClick={stopCountdown}>
            Cancel Timer
          </button>
        </>
      ) : (
        <div className="grid grid-cols-4 gap-1.5 px-2 pb-1">
          {[1, 5, 10, 15, 20, 25, 45, 60].map((m) => (
            <button key={m} type="button" className="btn px-0" onClick={() => startCountdown(m)}>
              {m}m
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}

function SliderBody({
  label,
  icon: Icon,
  value,
  min = 0,
  onChange,
}: {
  label: string;
  icon: LucideIcon;
  value: number;
  min?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex size-full flex-col justify-center gap-1.5 px-3.5">
      <b className="font-semibold text-xs">{label}</b>
      <span className="flex items-center gap-2.5">
        <Icon size={14} strokeWidth={2.25} className="shrink-0" />
        <Slider label={label} className="flex-1" min={min} value={value} onChange={onChange} />
      </span>
    </div>
  );
}

const DisplayBody = () => {
  const { brightness, set } = useSettings();
  return (
    <SliderBody label="Display" icon={Sun} min={0.3} value={brightness} onChange={(v) => set({ brightness: v })} />
  );
};
const SoundBody = () => {
  const volume = useMusic((s) => s.volume);
  return <SliderBody label="Sound" icon={volumeIcon(volume)} value={volume} onChange={useMusic.getState().setVolume} />;
};

const onFullscreen = (cb: () => void) => {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
};

const SMALL: ControlSize[] = ["1x1", "2x1"];
/** A two-state setting: reads it, and flips it when run. */
const flag = (key: "wifi" | "bluetooth" | "airdrop" | "focus" | "stageManager" | "nightShift") => ({
  useStatus: () => ({ on: useSettings((s) => s[key]) }),
  run: () => settings().set({ [key]: !settings()[key] }),
});

export const CONTROLS: ControlDef[] = [
  {
    id: "wifi",
    name: "Wi-Fi",
    icon: Wifi,
    category: "Connectivity",
    sizes: SMALL,
    ...flag("wifi"),
    useStatus: () => {
      const on = useSettings((s) => s.wifi);
      const network = useSettings((s) => s.wifiNetwork);
      return { on, detail: on ? network : "Off", icon: on ? Wifi : WifiOff };
    },
    Detail: WifiDetail,
  },
  {
    id: "bluetooth",
    name: "Bluetooth",
    icon: Bluetooth,
    category: "Connectivity",
    sizes: SMALL,
    ...flag("bluetooth"),
    Detail: BluetoothDetail,
  },
  { id: "airdrop", name: "AirDrop", icon: Radio, category: "Connectivity", sizes: SMALL, ...flag("airdrop") },
  {
    id: "battery",
    name: "Battery",
    icon: BatteryMedium,
    category: "Connectivity",
    sizes: SMALL,
    useStatus: () => {
      const battery = useBattery();
      return { on: false, detail: battery ? `${Math.round(battery.level * 100)}%` : "Unknown" };
    },
    Detail: BatteryDetail,
  },
  {
    id: "display",
    name: "Display",
    icon: Sun,
    category: "Display & Sound",
    sizes: ["4x1"],
    Body: DisplayBody,
    Detail: DisplayDetail,
  },
  {
    id: "sound",
    name: "Sound",
    icon: Volume2,
    category: "Display & Sound",
    sizes: ["4x1"],
    useStatus: () => ({ on: false, icon: volumeIcon(useMusic((s) => s.volume)) }),
    Body: SoundBody,
    Detail: SoundDetail,
  },
  {
    id: "nowplaying",
    name: "Now Playing",
    icon: Music,
    category: "Display & Sound",
    sizes: ["2x2", "4x1"],
    Body: NowPlayingBody,
    Detail: NowPlayingDetail,
  },
  {
    id: "darkmode",
    name: "Dark Mode",
    icon: Moon,
    category: "Display & Sound",
    sizes: SMALL,
    useStatus: () => ({ on: useIsDark() }),
    run: () => settings().set({ appearance: document.documentElement.classList.contains("dark") ? "light" : "dark" }),
    tint: "#5e5ce6",
  },
  {
    id: "nightshift",
    name: "Night Shift",
    icon: Sunset,
    category: "Display & Sound",
    sizes: SMALL,
    ...flag("nightShift"),
    tint: "#ff9f0a",
  },
  {
    id: "focus",
    name: "Focus",
    icon: Moon,
    category: "Focus",
    sizes: SMALL,
    ...flag("focus"),
    useStatus: () => {
      const on = useSettings((s) => s.focus);
      return { on, detail: on ? "Do Not Disturb" : undefined };
    },
    tint: "#5e5ce6",
    Detail: FocusDetail,
  },
  {
    id: "notifications",
    name: "Notification Center",
    icon: BellOff,
    category: "Focus",
    sizes: SMALL,
    opens: true,
    run: () => useSystem.getState().toggle("notifications"),
  },
  {
    id: "stage",
    name: "Stage Manager",
    icon: GalleryVerticalEnd,
    category: "Desktop",
    sizes: SMALL,
    ...flag("stageManager"),
  },
  {
    id: "mission",
    name: "Mission Control",
    icon: LayoutGrid,
    category: "Desktop",
    sizes: SMALL,
    opens: true,
    run: () => useSystem.getState().toggle("mission"),
  },
  {
    id: "showdesktop",
    name: "Show Desktop",
    icon: AppWindow,
    category: "Desktop",
    sizes: SMALL,
    opens: true,
    run: () => useSystem.getState().setShowDesktop(true),
  },
  {
    id: "hidedock",
    name: "Hide Dock",
    icon: PanelBottomClose,
    category: "Desktop",
    sizes: SMALL,
    useStatus: () => ({ on: useSettings((s) => s.dock.autohide) }),
    run: () => settings().setDock({ autohide: !settings().dock.autohide }),
  },
  {
    id: "wallpaper",
    name: "Next Wallpaper",
    icon: Images,
    category: "Desktop",
    sizes: SMALL,
    run: () => settings().set({ wallpaper: (settings().wallpaper + 1) % WALLPAPERS.length }),
  },
  {
    id: "fullscreen",
    name: "Fill Screen",
    icon: Maximize,
    category: "Desktop",
    sizes: SMALL,
    useStatus: () => ({ on: useSyncExternalStore(onFullscreen, () => document.fullscreenElement !== null) }),
    run: () => {
      const change = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
      change.catch(() => undefined);
    },
  },
  {
    id: "screensaver",
    name: "Screen Saver",
    icon: MonitorPlay,
    category: "Desktop",
    sizes: SMALL,
    opens: true,
    run: () => useSystem.getState().setScreensaver(true),
  },
  {
    id: "timer",
    name: "Timer",
    icon: Timer,
    category: "Utilities",
    sizes: SMALL,
    useStatus: () => {
      const current = useCountdown((s) => s.current);
      const now = useNow(current !== null);
      return { on: current !== null, detail: current ? formatLeft(current.endsAt - now) : undefined };
    },
    tint: "#ff9f0a",
    Detail: TimerDetail,
  },
  {
    id: "calculator",
    name: "Calculator",
    icon: Calculator,
    category: "Utilities",
    sizes: SMALL,
    opens: true,
    run: () => activateApp("calculator"),
  },
  {
    id: "note",
    name: "Quick Note",
    icon: SquarePen,
    category: "Utilities",
    sizes: SMALL,
    opens: true,
    run: () => {
      useNotes.getState().add("Notes");
      useWindows.getState().open("notes");
    },
  },
  {
    id: "journal",
    name: "Journal Entry",
    icon: NotebookPen,
    category: "Utilities",
    sizes: SMALL,
    opens: true,
    run: () => {
      useJournal.getState().add({});
      useWindows.getState().open("journal");
    },
  },
  {
    id: "photos",
    name: "Photos",
    icon: Camera,
    category: "Utilities",
    sizes: SMALL,
    opens: true,
    run: () => activateApp("photos"),
  },
  {
    id: "displays",
    name: "Displays",
    icon: Monitor,
    category: "Utilities",
    sizes: SMALL,
    opens: true,
    run: () => openPane("Displays"),
  },
  {
    id: "lock",
    name: "Lock Screen",
    icon: Lock,
    category: "Utilities",
    sizes: SMALL,
    opens: true,
    run: () => useSystem.getState().setPhase("login"),
  },
];

export const getControl = (id: string) => CONTROLS.find((c) => c.id === id);

/** Stable stand-in so every control can be read with the same hook call. */
const noStatus: NonNullable<ControlDef["useStatus"]> = () => ({ on: false });
export const statusHook = (control: ControlDef) => control.useStatus ?? noStatus;

export function toggleExtra(id: string) {
  const { menuExtras, set } = settings();
  set({ menuExtras: menuExtras.includes(id) ? menuExtras.filter((e) => e !== id) : [id, ...menuExtras] });
}

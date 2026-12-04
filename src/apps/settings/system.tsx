import { Check, Headphones, Keyboard, Laptop, Lock, Mouse, Speaker, Wifi } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { APPS } from "../../os/apps";
import { formatSize, ROOT, sizeOf, useFs } from "../../os/fs";
import { useMusic } from "../../os/music";
import { useSettings } from "../../os/settings";
import { AppIcon } from "../../ui/AppIcon";
import { Slider } from "../../ui/Slider";
import { Group, Row } from "./Group";

/** Panes for the hardware and system parts of System Settings. Devices and networks are simulated. */

const Switch = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) => (
  <input
    type="checkbox"
    className="switch"
    aria-label={label}
    checked={on}
    onChange={(e) => onChange(e.target.checked)}
  />
);

const scale = (left: string, right: string, control: ReactNode) => (
  <span className="flex items-center gap-2 text-[11px] text-muted">
    {left}
    {control}
    {right}
  </span>
);

const NETWORKS: { name: string; secure: boolean; bars: number }[] = [
  { name: "Home Network", secure: true, bars: 3 },
  { name: "Kafe Misafir", secure: false, bars: 2 },
  { name: "Office-5G", secure: true, bars: 3 },
  { name: "iPhone", secure: true, bars: 1 },
];

function Bars({ bars }: { bars: number }) {
  return (
    <span role="img" className="flex items-end gap-px" aria-label={`${bars} of 3 bars`}>
      {[1, 2, 3].map((b) => (
        <span
          key={b}
          className={`w-[3px] rounded-sm ${b <= bars ? "bg-current" : "bg-current/25"}`}
          style={{ height: 3 + b * 3 }}
        />
      ))}
    </span>
  );
}

export function WifiPane() {
  const wifi = useSettings((s) => s.wifi);
  const network = useSettings((s) => s.wifiNetwork);
  const set = useSettings((s) => s.set);
  const [joining, setJoining] = useState<string | null>(null);

  // Joining takes a moment, as it does on a real network.
  useEffect(() => {
    if (!joining) return;
    const timer = setTimeout(() => {
      set({ wifiNetwork: joining });
      setJoining(null);
    }, 900);
    return () => clearTimeout(timer);
  }, [joining, set]);

  return (
    <div className="flex flex-col gap-5">
      <Group>
        <Row label="Wi-Fi">
          <Switch label="Wi-Fi" on={wifi} onChange={(on) => set({ wifi: on })} />
        </Row>
        {wifi && (
          <Row label={network} detail="Connected">
            <Lock size={12} className="text-muted" />
            <Wifi size={15} />
          </Row>
        )}
      </Group>
      {wifi && (
        <Group title="Other Networks">
          {NETWORKS.filter((n) => n.name !== network).map((n) => (
            <Row key={n.name} label={n.name} detail={joining === n.name ? "Joining…" : undefined}>
              {n.secure && <Lock size={12} className="text-muted" />}
              <Bars bars={n.bars} />
              <button type="button" className="btn" disabled={!!joining} onClick={() => setJoining(n.name)}>
                Connect
              </button>
            </Row>
          ))}
        </Group>
      )}
    </div>
  );
}

const DEVICES: { name: string; icon: ReactNode; kind: string }[] = [
  { name: "Magic Keyboard", icon: <Keyboard size={16} />, kind: "Keyboard" },
  { name: "Magic Mouse", icon: <Mouse size={16} />, kind: "Mouse" },
  { name: "AirPods Pro", icon: <Headphones size={16} />, kind: "Headphones" },
  { name: "HomePod mini", icon: <Speaker size={16} />, kind: "Speaker" },
];

export function BluetoothPane() {
  const on = useSettings((s) => s.bluetooth);
  const connected = useSettings((s) => s.btConnected);
  const set = useSettings((s) => s.set);
  const toggle = (name: string) =>
    set({ btConnected: connected.includes(name) ? connected.filter((n) => n !== name) : [...connected, name] });
  return (
    <div className="flex flex-col gap-5">
      <Group>
        <Row label="Bluetooth" detail={on ? "This Mac is discoverable as “macOS Web”." : undefined}>
          <Switch label="Bluetooth" on={on} onChange={(v) => set({ bluetooth: v })} />
        </Row>
      </Group>
      {on && (
        <Group title="My Devices">
          {DEVICES.map((d) => (
            <div key={d.name} className="group-row">
              <span className="flex items-center gap-2.5">
                <span className="grid size-7 place-items-center rounded-full bg-hover">{d.icon}</span>
                <span>
                  <p>{d.name}</p>
                  <p className="text-muted text-xs">{connected.includes(d.name) ? "Connected" : "Not Connected"}</p>
                </span>
              </span>
              <button type="button" className="btn" onClick={() => toggle(d.name)}>
                {connected.includes(d.name) ? "Disconnect" : "Connect"}
              </button>
            </div>
          ))}
        </Group>
      )}
    </div>
  );
}

export function NotificationsPane() {
  const muted = useSettings((s) => s.mutedApps);
  const previews = useSettings((s) => s.notificationPreviews);
  const set = useSettings((s) => s.set);
  return (
    <div className="flex flex-col gap-5">
      <Group title="Notification Center">
        <Row label="Show previews">
          <select
            aria-label="Show previews"
            className="popup"
            value={previews ? "always" : "never"}
            onChange={(e) => set({ notificationPreviews: e.target.value === "always" })}
          >
            <option value="always">Always</option>
            <option value="never">Never</option>
          </select>
        </Row>
      </Group>
      <Group title="Application Notifications">
        {APPS.filter((a) => !a.hidden).map((app) => (
          <div key={app.id} className="group-row">
            <span className="flex items-center gap-2.5">
              <span className="size-7">
                <AppIcon app={app} />
              </span>
              <span>
                <p>{app.name}</p>
                <p className="text-muted text-xs">{muted.includes(app.id) ? "Off" : "Banners, Sounds, Badges"}</p>
              </span>
            </span>
            <Switch
              label={`${app.name} notifications`}
              on={!muted.includes(app.id)}
              onChange={(on) => set({ mutedApps: on ? muted.filter((m) => m !== app.id) : [...muted, app.id] })}
            />
          </div>
        ))}
      </Group>
    </div>
  );
}

export function FocusPane() {
  const focus = useSettings((s) => s.focus);
  const set = useSettings((s) => s.set);
  return (
    <Group>
      <Row
        label="Do Not Disturb"
        detail="Notifications are silenced and go straight to Notification Center while Focus is on."
      >
        <Switch label="Do Not Disturb" on={focus} onChange={(on) => set({ focus: on })} />
      </Row>
    </Group>
  );
}

export function SoundPane() {
  const s = useSettings();
  const volume = useMusic((m) => m.volume);
  const [output, setOutput] = useState("MacBook Speakers");
  const connected = useSettings((x) => x.btConnected);
  const outputs = [
    "MacBook Speakers",
    ...["AirPods Pro", "HomePod mini"].filter((d) => s.bluetooth && connected.includes(d)),
  ];
  return (
    <div className="flex flex-col gap-5">
      <Group title="Sound Effects">
        <Row label="Alert volume">
          {scale(
            "",
            "",
            <Slider
              label="Alert volume"
              className="w-40"
              value={s.alertVolume}
              onChange={(v) => s.set({ alertVolume: v })}
            />,
          )}
        </Row>
        <Row label="Play user interface sound effects">
          <Switch
            label="Play user interface sound effects"
            on={s.uiSounds}
            onChange={(on) => s.set({ uiSounds: on })}
          />
        </Row>
      </Group>
      <Group title="Output">
        {outputs.map((name) => (
          <button key={name} type="button" className="group-row w-full text-left" onClick={() => setOutput(name)}>
            <span className="flex items-center gap-2.5">
              {name === "MacBook Speakers" ? <Laptop size={16} /> : <Speaker size={16} />}
              {name}
            </span>
            {output === name && <Check size={15} className="text-accent" />}
          </button>
        ))}
        <Row label="Output volume">
          <Slider label="Output volume" className="w-40" value={volume} onChange={useMusic.getState().setVolume} />
        </Row>
      </Group>
    </div>
  );
}

export function DisplaysPane() {
  const s = useSettings();
  return (
    <div className="flex flex-col gap-5">
      <div className="grid place-items-center py-2">
        <span className="grid h-24 w-40 place-items-center rounded-[8px] border-[5px] border-zinc-800 bg-gradient-to-br from-sky-300 to-indigo-500 text-white text-xs shadow-md">
          {screen.width} × {screen.height}
        </span>
        <p className="mt-2 font-semibold text-[13px]">Built-in Display</p>
      </div>
      <Group>
        <Row label="Brightness">
          <Slider
            label="Brightness"
            className="w-44"
            min={0.3}
            value={s.brightness}
            onChange={(v) => s.set({ brightness: v })}
          />
        </Row>
      </Group>
      <Group title="Night Shift">
        <Row label="Night Shift" detail="Shifts the colours of the display to the warmer end of the spectrum.">
          <Switch label="Night Shift" on={s.nightShift} onChange={(on) => s.set({ nightShift: on })} />
        </Row>
        <Row label="Colour temperature">
          {scale(
            "Less Warm",
            "More Warm",
            <Slider
              label="Colour temperature"
              className="w-32"
              value={s.nightShiftWarmth}
              onChange={(v) => s.set({ nightShiftWarmth: v })}
            />,
          )}
        </Row>
      </Group>
    </div>
  );
}

function StorageBar() {
  const nodes = useFs((s) => s.nodes);
  const [quota, setQuota] = useState<StorageEstimate | null>(null);
  useEffect(() => {
    navigator.storage?.estimate().then(setQuota);
  }, []);
  const files = Object.values(nodes).filter((n) => n.kind === "file");
  const kinds: [string, string, number][] = [
    ["Images", "#ff9f0a", 0],
    ["Music", "#ff375f", 0],
    ["Documents", "#0a84ff", 0],
    ["Applications", "#8e8e93", 0],
  ];
  for (const f of files) {
    const size = f.content.length;
    const kind = f.mime.startsWith("image/")
      ? 0
      : f.mime.startsWith("audio/")
        ? 1
        : f.mime === "application/x-app"
          ? 3
          : 2;
    const entry = kinds[kind];
    if (entry) entry[2] += size;
  }
  const used = sizeOf(nodes, ROOT);
  const total = Math.max(quota?.quota ?? used * 20, used * 2);
  return (
    <div className="group-row flex-col items-stretch! gap-2">
      <p className="flex justify-between">
        <span>Macintosh HD</span>
        <span className="text-muted text-xs">
          {formatSize(used)} of {formatSize(total)} used
        </span>
      </p>
      <span className="flex h-3 overflow-hidden rounded-full bg-hover">
        {kinds.map(([label, color, size]) => (
          <span
            key={label}
            title={label}
            style={{ background: color, width: `${Math.max(size ? 1 : 0, (size / total) * 100)}%` }}
          />
        ))}
      </span>
      <span className="flex flex-wrap gap-3 text-[11px] text-muted">
        {kinds.map(([label, color, size]) => (
          <span key={label} className="flex items-center gap-1">
            <span className="size-2 rounded-full" style={{ background: color }} />
            {label} {formatSize(size)}
          </span>
        ))}
      </span>
    </div>
  );
}

export function GeneralPane() {
  const s = useSettings();
  const [checking, setChecking] = useState<"idle" | "checking" | "done">("idle");
  useEffect(() => {
    if (checking !== "checking") return;
    const timer = setTimeout(() => setChecking("done"), 1400);
    return () => clearTimeout(timer);
  }, [checking]);
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (
    <div className="flex flex-col gap-5">
      <Group title="About">
        <Row label="Name">
          <span className="text-muted">macOS Web</span>
        </Row>
        <Row label="Chip">
          <span className="text-muted">{navigator.hardwareConcurrency}-core browser engine</span>
        </Row>
        <Row label="Memory">
          <span className="text-muted">{memory ? `${memory} GB` : "Unknown"}</span>
        </Row>
        <Row label="macOS">
          <span className="text-muted">Tahoe 26.1</span>
        </Row>
      </Group>
      <Group title="Software Update">
        <Row
          label={checking === "done" ? "Your Mac is up to date" : "macOS Tahoe 26.1"}
          detail={checking === "checking" ? "Checking for updates…" : "Automatic updates are on."}
        >
          <button
            type="button"
            className="btn"
            disabled={checking === "checking"}
            onClick={() => setChecking("checking")}
          >
            Check Now
          </button>
        </Row>
      </Group>
      <Group title="Storage">
        <StorageBar />
      </Group>
      <Group title="Date & Time">
        <Row label="24-hour time">
          <Switch label="24-hour time" on={s.clock24h} onChange={(on) => s.set({ clock24h: on })} />
        </Row>
        <Row label="Show seconds in the menu bar">
          <Switch label="Show seconds" on={s.clockSeconds} onChange={(on) => s.set({ clockSeconds: on })} />
        </Row>
        <Row label="Time zone">
          <span className="text-muted">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
        </Row>
      </Group>
      <Group title="Login Items">
        {s.loginItems.length === 0 && (
          <p className="group-row text-muted text-xs">
            No apps open at login. Choose Options → Open at Login on an app in the Dock.
          </p>
        )}
        {s.loginItems.map((id) => {
          const app = APPS.find((a) => a.id === id);
          if (!app) return null;
          return (
            <div key={id} className="group-row">
              <span className="flex items-center gap-2.5">
                <span className="size-6">
                  <AppIcon app={app} />
                </span>
                {app.name}
              </span>
              <button
                type="button"
                className="btn"
                onClick={() => s.set({ loginItems: s.loginItems.filter((x) => x !== id) })}
              >
                Remove
              </button>
            </div>
          );
        })}
      </Group>
    </div>
  );
}

const AFTER: [string, number][] = [
  ["Never", 0],
  ["1 minute", 1],
  ["2 minutes", 2],
  ["5 minutes", 5],
  ["10 minutes", 10],
  ["20 minutes", 20],
];

export function LockScreenPane() {
  const s = useSettings();
  return (
    <Group>
      <Row label="Start Screen Saver when inactive">
        <select
          aria-label="Start Screen Saver when inactive"
          className="popup"
          value={s.screenSaverAfter}
          onChange={(e) => s.set({ screenSaverAfter: Number(e.target.value) })}
        >
          {AFTER.map(([label, minutes]) => (
            <option key={minutes} value={minutes}>
              {minutes ? `For ${label}` : label}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Require password after screen saver begins">
        <Switch label="Require password" on={s.requirePassword} onChange={(on) => s.set({ requirePassword: on })} />
      </Row>
    </Group>
  );
}

const GLOBAL_SHORTCUTS: [string, string][] = [
  ["⌘Space", "Spotlight"],
  ["⌘Tab", "Switch apps"],
  ["⌃↑ / F3", "Mission Control"],
  ["⌃↓", "Application windows"],
  ["⌃← / ⌃→", "Move between Spaces"],
  ["⌘F3 / F11", "Show Desktop"],
  ["⌃⌘Q", "Lock Screen"],
  ["⇧⌘Q", "Log Out"],
];

export function KeyboardPane() {
  const s = useSettings();
  const isMac = navigator.userAgent.includes("Mac");
  return (
    <div className="flex flex-col gap-5">
      <Group>
        <Row label="Key repeat rate">
          {scale(
            "Slow",
            "Fast",
            <Slider
              label="Key repeat rate"
              className="w-32"
              value={s.keyRepeat}
              onChange={(v) => s.set({ keyRepeat: v })}
            />,
          )}
        </Row>
      </Group>
      <Group title="Keyboard Shortcuts">
        {GLOBAL_SHORTCUTS.map(([keys, label]) => (
          <Row key={label} label={label}>
            <kbd className="font-sans text-muted">{keys}</kbd>
          </Row>
        ))}
      </Group>
      {!isMac && (
        <p className="px-1 text-muted text-xs">
          On this keyboard ⌘ is Ctrl and ⌃ / ⌥ are Alt, because the browser keeps the Windows key for itself.
        </p>
      )}
    </div>
  );
}

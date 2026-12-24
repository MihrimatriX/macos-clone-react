import { ACTIONS, quickKeyOf } from "../../os/actions";
import { useClips } from "../../os/clipboard";
import { DEFAULT_CONTROLS, DEFAULT_EXTRAS, type MenuBarHide, useSettings } from "../../os/settings";
import { useSystem } from "../../os/system";
import { CONTROLS, toggleExtra } from "../../shell/controls";
import { Group, Row } from "./Group";

/** Panes for the parts of the desktop Tahoe made adjustable: Control Center, the menu bar and Spotlight. */

const HIDE: Record<MenuBarHide, string> = {
  always: "Always",
  desktop: "On Desktop Only",
  fullscreen: "In Full Screen Only",
  never: "Never",
};

const Switch = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) => (
  <input
    type="checkbox"
    className="switch"
    aria-label={label}
    checked={on}
    onChange={(e) => onChange(e.target.checked)}
  />
);

/** One switch per control, for whether it sits in the menu bar. */
function MenuBarSwitches() {
  const extras = useSettings((s) => s.menuExtras);
  return (
    <Group title="Menu Bar Controls">
      {CONTROLS.map((c) => (
        <div key={c.id} className="group-row min-h-10">
          <span className="flex items-center gap-2.5">
            <c.icon size={16} className="text-muted" />
            {c.name}
          </span>
          <Switch label={`${c.name} in menu bar`} on={extras.includes(c.id)} onChange={() => toggleExtra(c.id)} />
        </div>
      ))}
    </Group>
  );
}

export function MenuBarPane() {
  const s = useSettings();
  return (
    <div className="flex flex-col gap-5">
      <Group>
        <Row label="Automatically hide and show the menu bar">
          <select
            aria-label="Automatically hide and show the menu bar"
            className="popup"
            value={s.menuBarHide}
            onChange={(e) => s.set({ menuBarHide: e.target.value as MenuBarHide })}
          >
            {Object.entries(HIDE).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Show menu bar background">
          <Switch
            label="Show menu bar background"
            on={s.menuBarBackground}
            onChange={(menuBarBackground) => s.set({ menuBarBackground })}
          />
        </Row>
      </Group>
      <Group title="Clock">
        <Row label="24-hour time">
          <Switch label="24-hour time" on={s.clock24h} onChange={(clock24h) => s.set({ clock24h })} />
        </Row>
        <Row label="Display the time with seconds">
          <Switch label="Show seconds" on={s.clockSeconds} onChange={(clockSeconds) => s.set({ clockSeconds })} />
        </Row>
      </Group>
      <MenuBarSwitches />
    </div>
  );
}

export function ControlCenterPane() {
  const { controls, set } = useSettings();
  const names = controls.map((c) => CONTROLS.find((d) => d.id === c.id)?.name).filter(Boolean);
  return (
    <div className="flex flex-col gap-5">
      <Group>
        <Row label="Controls" detail={names.join(", ")}>
          <button type="button" className="btn" onClick={() => useSystem.getState().toggle("control")}>
            Open
          </button>
        </Row>
        <Row label="Reset Control Center" detail="Restores the original controls and menu bar items.">
          <button
            type="button"
            className="btn"
            onClick={() => set({ controls: DEFAULT_CONTROLS, menuExtras: DEFAULT_EXTRAS })}
          >
            Reset
          </button>
        </Row>
      </Group>
      <p className="px-1 text-muted text-xs">
        Choose Edit Controls in Control Center to add, remove and arrange controls. Control-click one to change its size
        or keep it in the menu bar.
      </p>
    </div>
  );
}

const KEEP: [string, number][] = [
  ["Off", 0],
  ["30 minutes", 0.5],
  ["8 hours", 8],
  ["7 days", 168],
];

export function SpotlightPane() {
  const { clipboardHours, quickKeys, set } = useSettings();
  const clips = useClips((s) => s.clips.length);
  return (
    <div className="flex flex-col gap-5">
      <Group title="Clipboard">
        <Row label="Keep clipboard history for" detail="Text copied on this desktop. It stays in this browser.">
          <select
            aria-label="Keep clipboard history for"
            className="popup"
            value={clipboardHours}
            onChange={(e) => set({ clipboardHours: Number(e.target.value) })}
          >
            {KEEP.map(([label, hours]) => (
              <option key={label} value={hours}>
                {label}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Clear Clipboard History">
          <button type="button" className="btn" disabled={!clips} onClick={() => useClips.setState({ clips: [] })}>
            Clear
          </button>
        </Row>
      </Group>
      <Group title="Quick Keys">
        {ACTIONS.map((action) => (
          <div key={action.id} className="group-row min-h-10">
            <span className="flex items-center gap-2.5">
              <action.icon size={16} className="text-muted" />
              {action.name}
            </span>
            <input
              aria-label={`Quick key for ${action.name}`}
              maxLength={4}
              className="field w-16 text-center font-mono text-xs"
              value={quickKeyOf(action, quickKeys)}
              onChange={(e) => set({ quickKeys: { ...quickKeys, [action.id]: e.target.value.trim().toLowerCase() } })}
            />
          </div>
        ))}
      </Group>
    </div>
  );
}

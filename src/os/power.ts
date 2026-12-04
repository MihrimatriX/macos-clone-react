import { getApp } from "./apps";
import { alert } from "./dialogs";
import { type SavedWindow, useSettings } from "./settings";
import { useSystem } from "./system";
import { useWindows } from "./windows";

const POWER = {
  restart: { phase: "boot", verb: "restart your computer", button: "Restart", gerund: "restart" },
  shutdown: { phase: "off", verb: "shut down your computer", button: "Shut Down", gerund: "shut down" },
  logout: { phase: "login", verb: "quit all applications and log out", button: "Log Out", gerund: "log out" },
} as const;

/**
 * Restart, Shut Down and Log Out ask first, as macOS does, with "Reopen windows when logging back in".
 * A document with unsaved changes interrupts them, and its window is brought forward to deal with it.
 */
export async function powerOff(kind: keyof typeof POWER) {
  const { phase, verb, button, gerund } = POWER[kind];
  const result = await alert(null, {
    title: `Are you sure you want to ${verb} now?`,
    message: "Open windows will close. Documents with unsaved changes will stop this.",
    suppression: "Reopen windows when logging back in",
    suppressionChecked: true,
    iconApp: "finder",
    buttons: [
      { label: button, role: "default" },
      { label: "Cancel", role: "cancel" },
    ],
  });
  if (result.button !== 0) return;
  const wm = useWindows.getState();
  const dirty = wm.wins.find((w) => w.dirty);
  if (dirty) {
    wm.focus(dirty.id);
    await alert(null, {
      iconApp: dirty.appId,
      title: `${getApp(dirty.appId).name} interrupted ${gerund}.`,
      message: `“${dirty.title.replace(/ — Edited$/, "")}” has unsaved changes. Save or close it, then try again.`,
    });
    return;
  }
  const saved: SavedWindow[] = result.suppressed
    ? wm.wins
        .filter((w) => !getApp(w.appId).hidden && !w.props.private)
        .sort((a, b) => a.z - b.z)
        .map(({ appId, props, x, y, w, h }) => ({ appId, props: { ...props }, x, y, w, h }))
    : [];
  useSettings.getState().set({ reopen: saved });
  useWindows.setState({ wins: [], focusedId: null });
  useSystem.getState().setPhase(phase);
}

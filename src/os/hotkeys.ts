import { useEffect } from "react";
import { EDIT_COMMANDS, flattenMenu, getApp, menusFor } from "./apps";
import { alert, hasSheet } from "./dialogs";
import { stepBrightness, stepVolume, toggleMute } from "./hud";
import { powerOff } from "./power";
import type { Tile } from "./screen";
import { useSettings } from "./settings";
import { useSystem } from "./system";
import { useUndo } from "./undo";
import { activeAppId, sendCommand, useWindows } from "./windows";

const isMac = typeof navigator !== "undefined" && navigator.userAgent.includes("Mac");

interface Combo {
  cmd: boolean;
  ctrl: boolean;
  shift: boolean;
  key: string;
}

/** "⇧⌘N" → { shift, cmd, key: "N" }. ⌥ is treated like ⌃ because both map to Alt outside macOS. */
function parseShortcut(shortcut: string): Combo {
  const combo: Combo = { cmd: false, ctrl: false, shift: false, key: "" };
  for (const [i, char] of [...shortcut].entries()) {
    if (char === "⌘") combo.cmd = true;
    else if (char === "⌃" || char === "⌥") combo.ctrl = true;
    else if (char === "⇧") combo.shift = true;
    else return { ...combo, key: shortcut.slice(i) };
  }
  return combo;
}

const CODES: Record<string, string> = {
  Backquote: "`",
  Comma: ",",
  BracketLeft: "[",
  BracketRight: "]",
  Equal: "=",
  Minus: "-",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Backspace: "⌫",
  Delete: "⌫",
  Space: "Space",
  Enter: "↩",
};

/** Physical key names, so Alt/Shift-modified characters still match the shortcut table. */
const keyName = (e: KeyboardEvent) => CODES[e.code] ?? e.code.replace(/^(Key|Digit)/, "");

// Browsers reserve the Windows key, so ⌘ maps to Ctrl and ⌃ to Alt everywhere except macOS.
export const cmdHeld = (e: { metaKey: boolean; ctrlKey: boolean }) => (isMac ? e.metaKey : e.ctrlKey);
const ctrlHeld = (e: KeyboardEvent) => (isMac ? e.ctrlKey : e.altKey);

export const matches = (e: KeyboardEvent, combo: Combo) =>
  keyName(e) === combo.key && cmdHeld(e) === combo.cmd && ctrlHeld(e) === combo.ctrl && e.shiftKey === combo.shift;

/** Running apps, most recently focused first; the order the ⌘Tab switcher shows. */
export function switcherApps() {
  const byRecency = [...useWindows.getState().wins].sort((a, b) => b.z - a.z);
  return [...new Set(byRecency.map((w) => w.appId))];
}

export function activateApp(appId: string) {
  const top = useWindows
    .getState()
    .wins.filter((w) => w.appId === appId)
    .sort((a, b) => b.z - a.z)[0];
  if (top) useWindows.getState().focus(top.id);
  else useWindows.getState().open(appId);
}

const isEditable = (el: EventTarget | null): el is HTMLElement =>
  el instanceof HTMLElement &&
  (el.isContentEditable ||
    el.tagName === "TEXTAREA" ||
    (el instanceof HTMLInputElement && !["checkbox", "radio", "range", "button", "submit", "file"].includes(el.type)));

/**
 * The text field that had focus before a menu took it. Choosing Edit → Copy from the menu bar moves focus
 * into the menu, so edit commands chosen there act on this field, the way AppKit's first responder works.
 */
let lastEditable: HTMLElement | null = null;
const onFocusIn = (e: FocusEvent) => {
  if (isEditable(e.target)) lastEditable = e.target;
  else if (e.target instanceof HTMLElement && !e.target.closest("[role=menu]")) lastEditable = null;
};

/** The remembered text field, if it still exists inside the focused window (or on screen with no window). */
function editTarget(winId: string | null) {
  if (!lastEditable?.isConnected) return null;
  const owner = lastEditable.closest("[data-win]")?.getAttribute("data-win") ?? null;
  return owner === winId ? lastEditable : null;
}

function editText(el: HTMLElement, command: string) {
  el.focus();
  if (command === "paste") {
    navigator.clipboard
      ?.readText()
      .then((text) => document.execCommand("insertText", false, text))
      .catch(() => undefined);
  } else if (command === "select-all" && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    el.select();
  } else {
    document.execCommand(command === "select-all" ? "selectAll" : command);
  }
}

/** Every shortcut in the app's menus, for the Help menu's shortcut sheet. */
function showShortcuts(appId: string) {
  const app = getApp(appId);
  const lines = menusFor(app).flatMap((menu) =>
    flattenMenu(menu.items).flatMap((item) => (item.shortcut ? [`${item.shortcut}  ${item.label}`] : [])),
  );
  alert(null, { title: `${app.name} Keyboard Shortcuts`, message: lines.join("\n") });
}

export function runCommand(command: string) {
  const wm = useWindows.getState();
  const appId = activeAppId(wm);
  const id = wm.focusedId;
  const field = EDIT_COMMANDS.has(command) ? editTarget(id) : null;
  if (field) return editText(field, command);
  if (command === "about") wm.open("about");
  else if (command === "about-app")
    alert(null, { title: getApp(appId).name, message: "Version 26.0\nmacOS Web · Drawn in code, no Apple assets." });
  else if (command === "settings") wm.open("settings");
  else if (command === "help") showShortcuts(appId);
  else if (command === "new-window") wm.open(appId);
  else if (command === "quit") wm.quit(appId);
  else if (command === "hide") wm.hide(appId);
  else if (command === "hide-others") wm.hideOthers(appId);
  else if (command === "show-all") wm.showAll();
  else if (command === "bring-all") wm.bringAllToFront(appId);
  else if (command === "cycle") wm.cycle(appId);
  // Finder keeps one undo stack for every window and the Desktop.
  else if (appId === "finder" && command === "undo") useUndo.getState().undo();
  else if (appId === "finder" && command === "redo") useUndo.getState().redo();
  // With no window focused, Finder's menus act on the Desktop.
  else if (!id) sendCommand("desktop", command);
  else if (command === "close") wm.requestClose(id);
  else if (command === "minimize") wm.minimize(id);
  else if (command === "zoom") wm.toggleMax(id);
  else if (command === "fullscreen") wm.toggleFullscreen(id);
  else if (command.startsWith("tile:")) wm.tile(id, command.slice(5) as Tile | "restore");
  else sendCommand(id, command);
}

function onKeyDown(e: KeyboardEvent) {
  const system = useSystem.getState();
  if (system.phase !== "desktop") return;
  const key = keyName(e);
  const run = (action: () => void) => {
    e.preventDefault();
    action();
  };

  if (matches(e, parseShortcut("⌃⌘Q"))) return run(() => system.setPhase("login"));
  if (matches(e, parseShortcut("⇧⌘Q"))) return run(() => powerOff("logout"));
  if (matches(e, parseShortcut("⌘Space"))) return run(() => system.toggleSpotlight("all"));
  if (matches(e, parseShortcut("⌥⌘Escape"))) return run(() => system.toggle("force-quit"));
  if (matches(e, parseShortcut("⌥⌘D"))) {
    const { dock, setDock } = useSettings.getState();
    return run(() => setDock({ autohide: !dock.autohide }));
  }
  if (key === "F1" || key === "F2") return run(() => stepBrightness(key === "F1" ? -1 : 1));
  if (key === "F4") return run(() => system.toggleSpotlight("apps"));
  if (key === "F10" || key === "AudioVolumeMute") return run(toggleMute);
  if (key === "AudioVolumeUp" || key === "AudioVolumeDown")
    return run(() => stepVolume(key === "AudioVolumeUp" ? 1 : -1));
  if (key === "F3" && cmdHeld(e)) return run(() => system.setShowDesktop(!system.showDesktop));
  if (key === "F11") return run(() => system.setShowDesktop(!system.showDesktop));
  if (key === "F3" || matches(e, parseShortcut("⌃↑"))) return run(() => system.toggle("mission"));
  if (matches(e, parseShortcut("⌃↓"))) {
    const appId = activeAppId(useWindows.getState());
    return run(() => (system.overlay === "mission" ? system.closeOverlay() : system.showAppWindows(appId)));
  }
  if (matches(e, parseShortcut("⌃←")) || matches(e, parseShortcut("⌃→")))
    return run(() => useWindows.getState().stepSpace(key === "←" ? -1 : 1));
  if (key === "Escape" && system.contextMenu) return run(system.closeContextMenu);
  if (key === "Escape" && system.overlay) return run(system.closeOverlay);
  if (key === "Tab" && cmdHeld(e)) {
    const count = switcherApps().length;
    if (count < 2) return;
    const current = system.switcher ?? 0;
    return run(() => system.setSwitcher((current + (e.shiftKey ? count - 1 : 1)) % count));
  }

  // Text fields own unmodified keys plus Backspace and arrows even with modifiers (word deletion, caret movement).
  const editing = isEditable(e.target);
  if (editing && (["⌫", "←", "→", "↑", "↓"].includes(key) || !(cmdHeld(e) || ctrlHeld(e)))) return;
  const { focusedId } = useWindows.getState();
  // A window showing a sheet only answers the sheet; ⌘Q still quits.
  const blocked = focusedId !== null && hasSheet(focusedId);
  for (const menu of menusFor(getApp(activeAppId(useWindows.getState())))) {
    for (const item of flattenMenu(menu.items)) {
      if (!item.shortcut || !matches(e, parseShortcut(item.shortcut))) continue;
      // ⌘C, ⌘V, ⌘Z… in a text field are the browser's own: leave them native.
      if (editing && EDIT_COMMANDS.has(item.command)) return;
      if (blocked && item.command !== "quit") return e.preventDefault();
      return run(() => runCommand(item.command));
    }
  }
}

function onKeyUp(e: KeyboardEvent) {
  const { switcher, setSwitcher } = useSystem.getState();
  if (switcher === null || cmdHeld(e)) return;
  const appId = switcherApps()[switcher];
  setSwitcher(null);
  if (appId) activateApp(appId);
}

export function useHotkeys() {
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("focusin", onFocusIn);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("focusin", onFocusIn);
    };
  }, []);
}

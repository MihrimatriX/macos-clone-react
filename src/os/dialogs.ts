import { create } from "zustand";

/*
 * Modal dialogs, the way AppKit presents them: a dialog owned by a window drops down as a sheet over that
 * window only (the rest of the desktop stays usable); a dialog with no owner is app-modal and centred on
 * screen. Every dialog is a promise, so callers read like `if (await confirm(...)) …`.
 */

export interface AlertButton {
  label: string;
  /** "default" is the blue button Return presses; "cancel" is what Escape presses. */
  role?: "default" | "cancel" | "destructive";
}

export interface AlertOptions {
  title: string;
  message?: string;
  /** Rightmost first, as AppKit lays them out. Defaults to a single OK. */
  buttons?: AlertButton[];
  /** Adds a "Do not ask again"-style checkbox; its state is reported in the result. */
  suppression?: string;
  /** Initial state of the suppression checkbox. */
  suppressionChecked?: boolean;
  /** Shows the yellow caution badge used for destructive questions. */
  caution?: boolean;
  /** App whose icon the alert shows; defaults to the owning or active app. */
  iconApp?: string;
}

export interface AlertResult {
  /** Index into `buttons`. */
  button: number;
  suppressed: boolean;
}

export interface OpenOptions {
  /** Mime types or "type/" prefixes that can be chosen; folders always stay browsable. */
  types?: string[];
  /** Folder shown first. */
  dirId?: string;
  multiple?: boolean;
  /** Choose folders instead of files. */
  folders?: boolean;
  prompt?: string;
}

export interface SaveOptions {
  name: string;
  dirId?: string;
  prompt?: string;
}

export interface SaveTarget {
  parentId: string;
  name: string;
  /** Id of an existing file the user agreed to replace. */
  replaces?: string;
}

type Base = { id: string; winId: string | null };
export type Dialog =
  | (Base & { kind: "alert"; options: AlertOptions; resolve: (r: AlertResult) => void })
  | (Base & { kind: "open"; options: OpenOptions; resolve: (ids: string[] | null) => void })
  | (Base & { kind: "save"; options: SaveOptions; resolve: (target: SaveTarget | null) => void });

interface DialogState {
  dialogs: Dialog[];
  dismiss: (id: string) => void;
}

export const useDialogs = create<DialogState>()((set) => ({
  dialogs: [],
  dismiss: (id) => set((s) => ({ dialogs: s.dialogs.filter((d) => d.id !== id) })),
}));

/** Distributive Omit, so each variant of the union keeps its own fields. */
type DialogInput = Dialog extends infer D ? (D extends Dialog ? Omit<D, "id"> : never) : never;

function present(dialog: DialogInput) {
  useDialogs.setState((s) => ({ dialogs: [...s.dialogs, { ...dialog, id: crypto.randomUUID() } as Dialog] }));
}

/** Shows an alert as a sheet on `winId` (or app-modal when null) and resolves with the button pressed. */
export function alert(winId: string | null, options: AlertOptions) {
  return new Promise<AlertResult>((resolve) => present({ kind: "alert", winId, options, resolve }));
}

/** OK / Cancel question; resolves true for OK. */
export async function confirm(winId: string | null, title: string, message?: string, ok = "OK", destructive = false) {
  const { button } = await alert(winId, {
    title,
    message,
    caution: destructive,
    buttons: [
      { label: ok, role: destructive ? "destructive" : "default" },
      { label: "Cancel", role: "cancel" },
    ],
  });
  return button === 0;
}

/** NSOpenPanel: resolves with the chosen node ids, or null when cancelled. */
export function openPanel(winId: string | null, options: OpenOptions = {}) {
  return new Promise<string[] | null>((resolve) => present({ kind: "open", winId, options, resolve }));
}

/** NSSavePanel: resolves with where to save (after any replace confirmation), or null when cancelled. */
export function savePanel(winId: string | null, options: SaveOptions) {
  return new Promise<SaveTarget | null>((resolve) => present({ kind: "save", winId, options, resolve }));
}

/** True when a window has a sheet up; its content should not take keyboard shortcuts meanwhile. */
export const hasSheet = (winId: string) => useDialogs.getState().dialogs.some((d) => d.winId === winId);

export const matchesType = (mime: string, types: string[]) =>
  types.some((type) => (type.endsWith("/") ? mime.startsWith(type) : mime === type));

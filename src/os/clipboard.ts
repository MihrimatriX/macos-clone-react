import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useSettings } from "./settings";
import { activeAppId, useWindows } from "./windows";

/** Something copied inside the desktop, as Spotlight's Clipboard view lists it. */
export interface Clip {
  id: string;
  text: string;
  appId: string;
  at: number;
}

const LIMIT = 50;
const MAX_LENGTH = 20_000;

/** Drops clips older than the retention set in Spotlight settings. */
export const freshClips = (clips: Clip[], hours: number, now = Date.now()) =>
  hours > 0 ? clips.filter((c) => now - c.at < hours * 3_600_000) : [];

export const useClips = create<{ clips: Clip[] }>()(
  persist(() => ({ clips: [] as Clip[] }), { name: "clipboard-history" }),
);

/** Remembers copied text; copying the same thing again moves it to the top. */
export function recordClip(text: string) {
  const hours = useSettings.getState().clipboardHours;
  if (!text.trim() || !hours) return;
  const clip = {
    id: crypto.randomUUID(),
    text: text.slice(0, MAX_LENGTH),
    appId: activeAppId(useWindows.getState()),
    at: Date.now(),
  };
  useClips.setState((s) => ({
    clips: [clip, ...freshClips(s.clips, hours).filter((c) => c.text !== clip.text)].slice(0, LIMIT),
  }));
}

/** Copies text to the system clipboard and the history. */
export function copyText(text: string) {
  navigator.clipboard?.writeText(text).catch(() => undefined);
  recordClip(text);
}

/** The text a copy or cut would take: the selection in a field, or on the page. Passwords are never read. */
function selectedText() {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement && el.type === "password") return "";
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
    return el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
  return document.getSelection()?.toString() ?? "";
}

/** Shell hook: watches copies made anywhere in the desktop. Nothing outside this page is ever read. */
export function useClipboardHistory() {
  useEffect(() => {
    const onCopy = () => recordClip(selectedText());
    document.addEventListener("copy", onCopy, true);
    document.addEventListener("cut", onCopy, true);
    return () => {
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("cut", onCopy, true);
    };
  }, []);
}

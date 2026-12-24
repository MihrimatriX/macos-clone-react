import { create } from "zustand";
import { useMusic } from "./music";
import { useSettings } from "./settings";

export type HudKind = "volume" | "brightness";

/** The small glass readout Tahoe drops from the top-right corner when a volume or brightness key is pressed. */
export const useHud = create<{ kind: HudKind | null; shownAt: number }>()(() => ({ kind: null, shownAt: 0 }));

const HUD_MS = 1600;
let timer: ReturnType<typeof setTimeout> | undefined;

export function showHud(kind: HudKind) {
  clearTimeout(timer);
  useHud.setState({ kind, shownAt: Date.now() });
  timer = setTimeout(() => useHud.setState({ kind: null }), HUD_MS);
}

const clamp = (v: number, min: number) => Math.round(Math.min(1, Math.max(min, v)) * 16) / 16;

export function stepVolume(delta: number) {
  const { volume, setVolume } = useMusic.getState();
  setVolume(clamp(volume + delta / 16, 0));
  showHud("volume");
}

let beforeMute = 0.7;
export function toggleMute() {
  const { volume, setVolume } = useMusic.getState();
  if (volume > 0) beforeMute = volume;
  setVolume(volume > 0 ? 0 : beforeMute);
  showHud("volume");
}

export function stepBrightness(delta: number) {
  const { brightness, set } = useSettings.getState();
  set({ brightness: clamp(brightness + delta / 16, 0.3) });
  showHud("brightness");
}

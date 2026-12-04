import { create } from "zustand";
import { persist } from "zustand/middleware";
import { fileUrl, TRASH, useFs } from "./fs";

/** Every audio file in the VFS, in name order; Music's library and Control Center's fallback queue. */
export const libraryIds = () =>
  Object.values(useFs.getState().nodes)
    .filter((n) => n.mime.startsWith("audio/") && n.parentId !== TRASH)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((n) => n.id);

/** One audio element for the whole OS, so playback survives closing the Music window. */
const audio = typeof Audio === "undefined" ? null : new Audio();

interface MusicState {
  queue: string[];
  index: number;
  playing: boolean;
  time: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
  play: (queue: string[], index: number) => void;
  toggle: () => void;
  skip: (delta: number) => void;
  seek: (time: number) => void;
  setVolume: (volume: number) => void;
  setShuffle: (on: boolean) => void;
  cycleRepeat: () => void;
  /** Puts a track right after the current one in the queue. */
  playNext: (id: string) => void;
}

export const useMusic = create<MusicState>()((set, get) => {
  const load = (index: number) => {
    const id = get().queue[index];
    const node = id ? useFs.getState().nodes[id] : undefined;
    if (!audio || !node) return;
    set({ index, time: 0 });
    audio.src = fileUrl(node);
    audio.play().catch(() => set({ playing: false }));
  };

  if (audio) {
    audio.addEventListener("timeupdate", () => set({ time: audio.currentTime }));
    audio.addEventListener("loadedmetadata", () => set({ duration: audio.duration }));
    audio.addEventListener("play", () => set({ playing: true }));
    audio.addEventListener("pause", () => set({ playing: false }));
    audio.addEventListener("ended", () => {
      const { repeat, shuffle, queue, index } = get();
      if (repeat === "one") {
        audio.currentTime = 0;
        audio.play().catch(() => set({ playing: false }));
      } else if (!shuffle && repeat === "off" && index === queue.length - 1) set({ playing: false, time: 0 });
      else get().skip(1);
    });
  }

  return {
    queue: [],
    index: 0,
    playing: false,
    time: 0,
    duration: 0,
    volume: 0.7,
    shuffle: false,
    repeat: "off",
    play: (queue, index) => {
      set({ queue });
      load(index);
    },
    toggle: () => {
      if (!audio) return;
      if (!audio.src) get().play(get().queue.length ? get().queue : libraryIds(), get().index);
      else if (audio.paused) audio.play().catch(() => set({ playing: false }));
      else audio.pause();
    },
    skip: (delta) => {
      const { queue, index, shuffle } = get();
      if (!queue.length) return;
      // Shuffle picks any other song; Previous still steps back through the list.
      if (shuffle && delta > 0 && queue.length > 1) {
        const pick = Math.floor(Math.random() * (queue.length - 1));
        load(pick >= index ? pick + 1 : pick);
      } else load((index + delta + queue.length) % queue.length);
    },
    seek: (time) => {
      if (audio) audio.currentTime = time;
    },
    setVolume: (volume) => {
      if (audio) audio.volume = volume;
      set({ volume });
    },
    setShuffle: (shuffle) => set({ shuffle }),
    cycleRepeat: () => set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" })),
    playNext: (id) => {
      const { queue, index } = get();
      if (!queue.length) return get().play([id], 0);
      const rest = queue.filter((q, i) => q !== id || i === index);
      const at = rest.indexOf(queue[index] ?? "") + 1;
      set({ queue: [...rest.slice(0, at), id, ...rest.slice(at)], index: at - 1 });
    },
  };
});

if (audio) audio.volume = useMusic.getState().volume;

export interface Playlist {
  id: string;
  name: string;
  tracks: string[];
}

/** User playlists; tracks are file ids, so a song moved in Finder stays in its playlists. */
export const usePlaylists = create<{ playlists: Playlist[] }>()(
  persist(() => ({ playlists: [] as Playlist[] }), { name: "music-playlists" }),
);

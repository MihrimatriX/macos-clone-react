import {
  Clock,
  ListMusic,
  Music2,
  Music as MusicIcon,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
} from "lucide-react";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type { AppProps } from "../os/apps";
import { confirm } from "../os/dialogs";
import { type FsNode, findChild, formatSize, HOME, kindLabel, sizeOf, TRASH, useFs } from "../os/fs";
import { useMusic, usePlaylists } from "../os/music";
import { useSystem } from "../os/system";
import { useCommand, useWindows } from "../os/windows";
import type { MenuItem } from "../ui/Menu";
import { Slider } from "../ui/Slider";

const clock = (seconds: number) =>
  Number.isFinite(seconds)
    ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`
    : "0:00";

const stripExtension = (name: string) => name.replace(/\.[^.]+$/, "");

/** Artwork drawn from the song's name, since the files carry none here. */
const hue = (text: string) => [...text].reduce((sum, ch) => sum * 31 + ch.charCodeAt(0), 7) % 360;
function Artwork({ name, className = "" }: { name?: string; className?: string }) {
  const h = name ? hue(name) : 320;
  return (
    <span
      className={`grid aspect-square place-items-center text-white ${className}`}
      style={{ background: `linear-gradient(135deg, hsl(${h} 75% 62%), hsl(${(h + 50) % 360} 70% 45%))` }}
    >
      <MusicIcon size={16} />
    </span>
  );
}

/** "library", "recent", or a playlist id. */
type Source = string;

export default function Music({ win }: AppProps) {
  const nodes = useFs((s) => s.nodes);
  const playlists = usePlaylists((s) => s.playlists);
  const library = Object.values(nodes)
    .filter((n) => n.mime.startsWith("audio/") && n.parentId !== TRASH)
    .sort((a, b) => a.name.localeCompare(b.name));
  const { queue, index, playing, time, duration, volume, shuffle, repeat } = useMusic(
    useShallow((s) => ({
      queue: s.queue,
      index: s.index,
      playing: s.playing,
      time: s.time,
      duration: s.duration,
      volume: s.volume,
      shuffle: s.shuffle,
      repeat: s.repeat,
    })),
  );
  const music = useMusic.getState();
  const openContextMenu = useSystem((s) => s.openContextMenu);
  const [source, setSource] = useState<Source>("library");
  const [selected, setSelected] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [upNext, setUpNext] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const currentId = queue[index];
  const current = currentId ? nodes[currentId] : undefined;
  const playlist = playlists.find((p) => p.id === source);

  const listed: FsNode[] = (
    playlist
      ? playlist.tracks.map((id) => nodes[id]).filter((n): n is FsNode => !!n && n.parentId !== TRASH)
      : source === "recent"
        ? [...library].sort((a, b) => b.createdAt - a.createdAt).slice(0, 25)
        : library
  ).filter((n) => n.name.toLowerCase().includes(query.toLowerCase()));
  const title = playlist?.name ?? (source === "recent" ? "Recently Added" : "Songs");

  /** Playing from a list queues that list, as Music does. */
  const playFrom = (id: string) => {
    const ids = listed.map((n) => n.id);
    music.play(ids, Math.max(0, ids.indexOf(id)));
  };

  // Opening an audio file from Finder plays it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the window is handed a file
  useEffect(() => {
    if (win.props.fileId)
      music.play(
        library.map((n) => n.id),
        Math.max(
          0,
          library.findIndex((n) => n.id === win.props.fileId),
        ),
      );
  }, [win.props.fileId]);

  const importFiles = async (files: FileList | null) => {
    const fs = useFs.getState();
    const musicDir = findChild(fs.nodes, HOME, "Music")?.id ?? HOME;
    for (const file of files ?? []) if (file.type.startsWith("audio/")) await fs.importFile(musicDir, file);
  };

  const setPlaylists = (change: (list: typeof playlists) => typeof playlists) =>
    usePlaylists.setState((s) => ({ playlists: change(s.playlists) }));
  const newPlaylist = (tracks: string[] = []) => {
    const id = crypto.randomUUID();
    const taken = new Set(playlists.map((p) => p.name));
    let name = "Untitled Playlist";
    for (let n = 2; taken.has(name); n++) name = `Untitled Playlist ${n}`;
    setPlaylists((list) => [...list, { id, name, tracks }]);
    setSource(id);
    setRenaming(id);
  };
  const addTo = (playlistId: string, trackId: string) =>
    setPlaylists((list) =>
      list.map((p) =>
        p.id === playlistId && !p.tracks.includes(trackId) ? { ...p, tracks: [...p.tracks, trackId] } : p,
      ),
    );
  const deletePlaylist = async (id: string) => {
    const name = playlists.find((p) => p.id === id)?.name ?? "";
    if (!(await confirm(win.id, `Delete the playlist “${name}”?`, "The songs stay in your library.", "Delete", true)))
      return;
    setPlaylists((list) => list.filter((p) => p.id !== id));
    if (source === id) setSource("library");
  };

  const trackMenu = (e: MouseEvent, track: FsNode) => {
    setSelected(track.id);
    const items: MenuItem[] = [
      { label: "Play", onSelect: () => playFrom(track.id) },
      { label: "Play Next", onSelect: () => music.playNext(track.id) },
      "sep",
      {
        label: "Add to Playlist",
        items: [
          { label: "New Playlist", onSelect: () => newPlaylist([track.id]) },
          ...(playlists.length ? (["sep"] as MenuItem[]) : []),
          ...playlists.map((p) => ({ label: p.name, onSelect: () => addTo(p.id, track.id) })),
        ],
      },
      ...(playlist
        ? [
            {
              label: "Remove from Playlist",
              onSelect: () =>
                setPlaylists((list) =>
                  list.map((p) =>
                    p.id === playlist.id ? { ...p, tracks: p.tracks.filter((t) => t !== track.id) } : p,
                  ),
                ),
            },
          ]
        : []),
      "sep",
      {
        label: "Show in Finder",
        onSelect: () => useWindows.getState().open("finder", { dirId: track.parentId ?? HOME }),
      },
    ];
    openContextMenu(e, items);
  };

  useCommand(win.id, (command) => {
    if (command === "toggle") music.toggle();
    if (command === "next") music.skip(1);
    if (command === "previous") music.skip(-1);
    if (command === "louder") music.setVolume(Math.min(1, volume + 0.1));
    if (command === "quieter") music.setVolume(Math.max(0, volume - 0.1));
    if (command === "import") fileInput.current?.click();
    if (command === "new-playlist") newPlaylist();
    if (command === "shuffle") music.setShuffle(!shuffle);
    if (command === "repeat") music.cycleRepeat();
    if (command === "up-next") setUpNext((v) => !v);
  });

  const sideItem = (id: Source, label: string, icon: ReactNode) =>
    renaming === id ? (
      <input
        // biome-ignore lint/a11y/noAutofocus: renaming a new playlist starts in its name field
        autoFocus
        aria-label="Playlist name"
        defaultValue={label}
        className="field mx-1 h-6 w-[calc(100%-8px)] text-[13px]"
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const name = e.target.value.trim() || label;
          setPlaylists((list) => list.map((p) => (p.id === id ? { ...p, name } : p)));
          setRenaming(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    ) : (
      <button
        type="button"
        aria-pressed={source === id}
        className={`flex h-7 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13px] ${source === id ? "bg-selected" : "hover:bg-hover"}`}
        onClick={() => setSource(id)}
        onDoubleClick={() => playlists.some((p) => p.id === id) && setRenaming(id)}
        onContextMenu={(e) =>
          playlists.some((p) => p.id === id) &&
          openContextMenu(e, [
            { label: "Rename", onSelect: () => setRenaming(id) },
            { label: "Delete from Library", onSelect: () => deletePlaylist(id) },
          ])
        }
        onDragOver={(e) => playlists.some((p) => p.id === id) && e.preventDefault()}
        onDrop={(e) => {
          const track = e.dataTransfer.getData("text/x-music-track");
          if (track) addTo(id, track);
        }}
      >
        <span className="text-accent">{icon}</span>
        <span className="truncate">{label}</span>
      </button>
    );

  return (
    <div
      className="flex h-full"
      onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        importFiles(e.dataTransfer.files);
      }}
    >
      <aside className="titlebar sidebar m-2 flex w-[208px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-2 pt-[42px] pb-2">
          <label className="search-field">
            <Search size={14} className="shrink-0" />
            <input
              type="search"
              aria-label="Search"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div>
            <p className="px-2 pb-1 font-semibold text-[11px] text-muted">Library</p>
            {sideItem("recent", "Recently Added", <Clock size={15} />)}
            {sideItem("library", "Songs", <Music2 size={15} />)}
          </div>
          <div>
            <p className="flex items-center px-2 pb-1 font-semibold text-[11px] text-muted">
              <span className="flex-1">Playlists</span>
              <button type="button" aria-label="New Playlist" className="hover:text-fg" onClick={() => newPlaylist()}>
                <Plus size={13} />
              </button>
            </p>
            {playlists.map((p) => (
              <div key={p.id}>{sideItem(p.id, p.name, <ListMusic size={15} />)}</div>
            ))}
          </div>
        </div>
      </aside>
      <div className="relative flex min-w-0 flex-1 flex-col bg-surface">
        <div className="titlebar absolute inset-x-0 top-0 z-10 h-11" />
        <div className="flex min-h-0 flex-1">
          <div className="@container min-w-0 flex-1 overflow-y-auto px-6 pt-11 pb-24">
            <div className="mb-4 flex items-end gap-4">
              {playlist && <Artwork name={playlist.name} className="size-24 rounded-[10px] shadow-md [&_svg]:size-9" />}
              <div>
                <h1 className="font-bold text-[26px]">{title}</h1>
                <p className="text-muted text-xs">
                  {listed.length} {listed.length === 1 ? "song" : "songs"}
                  {playlist ? " · Drag songs here from Songs" : " · Double-click to play · Drop audio files to import"}
                </p>
                {listed.length > 0 && (
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn-primary" onClick={() => playFrom(listed[0]?.id ?? "")}>
                      <Play size={12} className="mr-1 inline fill-current" /> Play
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        music.setShuffle(true);
                        const ids = listed.map((n) => n.id);
                        music.play(ids, Math.floor(Math.random() * ids.length));
                      }}
                    >
                      <Shuffle size={12} className="mr-1 inline" /> Shuffle
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="grid grid-cols-[2rem_minmax(0,1fr)_5rem] @lg:grid-cols-[2rem_minmax(0,1fr)_8rem_5rem] gap-3 border-line border-b px-2 pb-1 text-[11px] text-muted">
              <span className="text-right">#</span>
              <span>Title</span>
              <span className="hidden @lg:block">Kind</span>
              <span className="text-right">Size</span>
            </div>
            {listed.map((track, i) => {
              const isCurrent = track.id === currentId;
              const isSelected = track.id === selected;
              return (
                <button
                  key={track.id}
                  type="button"
                  draggable
                  className={`grid h-8 w-full grid-cols-[2rem_minmax(0,1fr)_5rem] @lg:grid-cols-[2rem_minmax(0,1fr)_8rem_5rem] items-center gap-3 rounded-[6px] px-2 text-left ${
                    isSelected ? "bg-accent text-white" : "even:bg-black/[0.03] dark:even:bg-white/[0.04]"
                  } ${isCurrent && !isSelected ? "text-accent" : ""}`}
                  onClick={() => setSelected(track.id)}
                  onDoubleClick={() => playFrom(track.id)}
                  onContextMenu={(e) => trackMenu(e, track)}
                  onDragStart={(e) => e.dataTransfer.setData("text/x-music-track", track.id)}
                >
                  <span className={`flex justify-end tabular-nums ${isSelected ? "" : "text-muted"}`}>
                    {isCurrent && playing ? <Volume2 size={13} /> : i + 1}
                  </span>
                  <span className="truncate font-medium">{stripExtension(track.name)}</span>
                  <span className={`hidden truncate @lg:block ${isSelected ? "" : "text-muted"}`}>
                    {kindLabel(track)}
                  </span>
                  <span className={`text-right tabular-nums ${isSelected ? "" : "text-muted"}`}>
                    {formatSize(sizeOf(nodes, track.id))}
                  </span>
                </button>
              );
            })}
          </div>
          {upNext && (
            <aside
              aria-label="Playing Next"
              className="w-64 shrink-0 overflow-y-auto border-line border-l p-3 pt-11 pb-24"
            >
              <h2 className="mb-2 font-bold text-[15px]">Playing Next</h2>
              {queue.length === 0 && <p className="text-muted text-xs">Nothing queued.</p>}
              {queue.slice(index).map((id, i) => {
                const node = nodes[id];
                if (!node) return null;
                return (
                  <button
                    // biome-ignore lint/suspicious/noArrayIndexKey: a song can be queued twice; its slot is its identity
                    key={`${id}-${i + index}`}
                    type="button"
                    className={`flex w-full items-center gap-2 rounded-[6px] p-1 text-left text-[12px] hover:bg-hover ${i === 0 ? "font-semibold" : ""}`}
                    onDoubleClick={() => music.play(queue, index + i)}
                  >
                    <Artwork name={node.name} className="size-8 rounded-[4px] [&_svg]:size-3" />
                    <span className="truncate">{stripExtension(node.name)}</span>
                  </button>
                );
              })}
            </aside>
          )}
        </div>
        {/* Tahoe's player: a glass capsule floating over the bottom of the library. */}
        <footer className="player-bar">
          <div className="flex items-center">
            <button
              type="button"
              aria-label="Shuffle"
              aria-pressed={shuffle}
              className={`tool ${shuffle ? "text-accent" : "text-muted"}`}
              onClick={() => music.setShuffle(!shuffle)}
            >
              <Shuffle />
            </button>
            <button type="button" aria-label="Previous" className="tool" onClick={() => music.skip(-1)}>
              <SkipBack className="fill-current" />
            </button>
            <button type="button" aria-label={playing ? "Pause" : "Play"} className="tool" onClick={music.toggle}>
              {playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
            </button>
            <button type="button" aria-label="Next" className="tool" onClick={() => music.skip(1)}>
              <SkipForward className="fill-current" />
            </button>
            <button
              type="button"
              aria-label={`Repeat ${repeat}`}
              aria-pressed={repeat !== "off"}
              className={`tool ${repeat === "off" ? "text-muted" : "text-accent"}`}
              onClick={music.cycleRepeat}
            >
              {repeat === "one" ? <Repeat1 /> : <Repeat />}
            </button>
          </div>
          <div className="mx-auto flex w-full min-w-0 max-w-md items-center gap-3">
            <Artwork name={current?.name} className="size-10 rounded-[8px]" />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="w-full truncate font-semibold text-xs">
                {current ? stripExtension(current.name) : "Not Playing"}
              </p>
              <div className="flex w-full items-center gap-2 text-[10px] text-muted tabular-nums">
                {clock(time)}
                <Slider
                  label="Seek"
                  className="flex-1"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={time}
                  onChange={music.seek}
                />
                {clock(duration)}
              </div>
            </div>
          </div>
          <span className="flex items-center gap-1.5 text-muted">
            <Volume2 size={15} />
            <Slider label="Volume" className="w-20" value={volume} onChange={music.setVolume} />
          </span>
          <button
            type="button"
            aria-label="Playing Next"
            aria-pressed={upNext}
            className={`tool ${upNext ? "text-accent" : ""}`}
            onClick={() => setUpNext(!upNext)}
          >
            <ListMusic />
          </button>
        </footer>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="audio/*"
        multiple
        hidden
        onChange={(e) => importFiles(e.target.files)}
      />
    </div>
  );
}

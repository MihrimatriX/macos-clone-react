import { ChevronLeft, ChevronRight, Heart, Images, Plus, RotateCw, SlidersHorizontal, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppProps } from "../../os/apps";
import { confirm } from "../../os/dialogs";
import { trashNodes } from "../../os/fileops";
import { type FsNode, fileUrl, findChild, HOME, isInside, TRASH, useFs } from "../../os/fs";
import { LOCALE } from "../../os/locale";
import { useSystem } from "../../os/system";
import { useCommand } from "../../os/windows";
import { Slider } from "../../ui/Slider";

interface Edit {
  rotate: number;
  light: number;
  contrast: number;
  color: number;
  mono: boolean;
}
const NO_EDIT: Edit = { rotate: 0, light: 0, contrast: 0, color: 0, mono: false };

/** Edits are non-destructive: the file stays as it is and Photos remembers the adjustments, as the real app does. */
const usePhotos = create<{
  favorites: string[];
  edits: Record<string, Edit>;
  albums: { id: string; name: string; ids: string[] }[];
}>()(
  persist(
    () => ({
      favorites: [] as string[],
      edits: {} as Record<string, Edit>,
      albums: [] as { id: string; name: string; ids: string[] }[],
    }),
    {
      name: "photos",
    },
  ),
);

const filterOf = (e: Edit = NO_EDIT) =>
  [
    `brightness(${1 + e.light * 0.6})`,
    `contrast(${1 + e.contrast * 0.6})`,
    `saturate(${e.mono ? 0 : 1 + e.color})`,
    e.mono ? "contrast(1.1)" : "",
  ].join(" ");

function Photo({ node, className = "", contain = false }: { node: FsNode; className?: string; contain?: boolean }) {
  const edit = usePhotos((s) => s.edits[node.id]);
  return (
    <img
      src={fileUrl(node)}
      alt={node.name}
      draggable={false}
      className={`${contain ? "object-contain" : "object-cover"} ${className}`}
      style={{ filter: filterOf(edit), transform: edit?.rotate ? `rotate(${edit.rotate}deg)` : undefined }}
    />
  );
}

type View = "library" | "favorites" | string;

export default function Photos({ win }: AppProps) {
  const nodes = useFs((s) => s.nodes);
  const { favorites, albums, edits } = usePhotos();
  const [view, setView] = useState<View>("library");
  const [size, setSize] = useState(0.5);
  const [selected, setSelected] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [editing, setEditing] = useState<Edit | null>(null);
  const [slideshow, setSlideshow] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const openContextMenu = useSystem((s) => s.openContextMenu);

  const library = Object.values(nodes)
    .filter(
      (n) =>
        n.kind === "file" &&
        n.mime.startsWith("image/") &&
        isInside(nodes, n.id, HOME) &&
        !isInside(nodes, n.id, TRASH),
    )
    // The same picture copied to several folders is one photo, as in an iCloud library.
    .filter((n, i, all) => all.findIndex((m) => m.content === n.content) === i)
    .sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name));
  const album = albums.find((a) => a.id === view);
  const shown =
    view === "favorites"
      ? library.filter((n) => favorites.includes(n.id))
      : album
        ? library.filter((n) => album.ids.includes(n.id))
        : library;
  const current = shown.find((n) => n.id === viewing);
  const index = current ? shown.indexOf(current) : -1;

  const toggleFavorite = (id: string) =>
    usePhotos.setState((s) => ({
      favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id],
    }));
  const rotate = (id: string) =>
    usePhotos.setState((s) => {
      const e = s.edits[id] ?? NO_EDIT;
      return { edits: { ...s.edits, [id]: { ...e, rotate: (e.rotate + 90) % 360 } } };
    });
  const remove = async (id: string) => {
    if (!(await confirm(win.id, "Delete this photo?", "It moves to the Trash in Finder.", "Delete", true))) return;
    trashNodes([id]);
    setViewing(null);
  };
  const addAlbum = (ids: string[] = []) => {
    const id = crypto.randomUUID();
    usePhotos.setState((s) => ({ albums: [...s.albums, { id, name: `Album ${s.albums.length + 1}`, ids }] }));
    setView(id);
  };
  const step = (delta: number) => {
    const next = shown[(index + delta + shown.length) % shown.length];
    if (next) setViewing(next.id);
  };
  const importFiles = async (files: FileList | null) => {
    const fs = useFs.getState();
    const pictures = findChild(fs.nodes, HOME, "Pictures")?.id ?? HOME;
    for (const file of files ?? []) if (file.type.startsWith("image/")) await fs.importFile(pictures, file);
  };

  useEffect(() => {
    if (!slideshow || !viewing) return;
    const timer = setInterval(() => step(1), 3000);
    return () => clearInterval(timer);
  });

  useCommand(win.id, (command) => {
    const target = viewing ?? selected;
    if (command === "import") fileInput.current?.click();
    if (command === "bigger") setSize((v) => Math.min(1, v + 0.15));
    if (command === "smaller") setSize((v) => Math.max(0, v - 0.15));
    if (command === "slideshow" && shown[0]) {
      setViewing(viewing ?? shown[0].id);
      setSlideshow(true);
    }
    if (!target) return;
    if (command === "favorite") toggleFavorite(target);
    if (command === "rotate") rotate(target);
    if (command === "delete") remove(target);
    if (command === "edit") {
      setViewing(target);
      setEditing(edits[target] ?? NO_EDIT);
    }
  });

  const cell = 110 + size * 170;
  const months = new Map<string, FsNode[]>();
  for (const n of shown) {
    const label = new Date(n.createdAt).toLocaleDateString(LOCALE, { month: "long", year: "numeric" });
    months.set(label, [...(months.get(label) ?? []), n]);
  }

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
      <nav className="titlebar sidebar m-2 flex w-[200px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-[42px] pb-2">
          <div className="flex flex-col gap-px">
            <h3 className="px-2 pb-0.5 font-semibold text-[11px] text-muted">Photos</h3>
            {(
              [
                ["library", "Library", <Images key="l" size={15} />, library.length],
                [
                  "favorites",
                  "Favorites",
                  <Heart key="f" size={15} />,
                  favorites.filter((f) => library.some((n) => n.id === f)).length,
                ],
              ] as const
            ).map(([id, label, icon, count]) => (
              <button
                key={id}
                type="button"
                className={`flex h-7 items-center gap-2 rounded-[9px] px-2 text-left ${view === id ? "bg-selected" : ""}`}
                onClick={() => {
                  setView(id);
                  setViewing(null);
                }}
              >
                <span className="text-accent">{icon}</span>
                <span className="flex-1">{label}</span>
                <span className="text-muted text-xs">{count}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-px">
            <h3 className="flex items-center px-2 pb-0.5 font-semibold text-[11px] text-muted">
              <span className="flex-1">Albums</span>
              <button type="button" aria-label="New Album" onClick={() => addAlbum()}>
                <Plus size={13} />
              </button>
            </h3>
            {albums.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`flex h-7 items-center gap-2 rounded-[9px] px-2 text-left ${view === a.id ? "bg-selected" : ""}`}
                onClick={() => {
                  setView(a.id);
                  setViewing(null);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const id = e.dataTransfer.getData("text/x-photo");
                  if (id)
                    usePhotos.setState((s) => ({
                      albums: s.albums.map((x) =>
                        x.id === a.id && !x.ids.includes(id) ? { ...x, ids: [...x.ids, id] } : x,
                      ),
                    }));
                }}
                onContextMenu={(e) =>
                  openContextMenu(e, [
                    {
                      label: "Delete Album",
                      onSelect: () => {
                        usePhotos.setState((s) => ({ albums: s.albums.filter((x) => x.id !== a.id) }));
                        setView("library");
                      },
                    },
                  ])
                }
              >
                <span className="size-5 overflow-hidden rounded-[4px] bg-hover">
                  {library.find((n) => a.ids.includes(n.id)) && (
                    <Photo node={library.find((n) => a.ids.includes(n.id)) as FsNode} className="size-full" />
                  )}
                </span>
                <span className="flex-1 truncate">{a.name}</span>
                <span className="text-muted text-xs">{a.ids.length}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>
      <main className="relative flex min-w-0 flex-1 flex-col bg-surface">
        <div className="titlebar toolbar gap-2">
          {current ? (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setViewing(null);
                  setEditing(null);
                  setSlideshow(false);
                }}
              >
                <ChevronLeft size={13} className="inline" /> Back
              </button>
              <span className="min-w-0 flex-1 truncate text-center font-semibold text-[13px]">{current.name}</span>
              <button type="button" aria-label="Favorite" className="tool" onClick={() => toggleFavorite(current.id)}>
                <Heart className={favorites.includes(current.id) ? "fill-current text-[#ff375f]" : ""} />
              </button>
              <button type="button" aria-label="Rotate" className="tool" onClick={() => rotate(current.id)}>
                <RotateCw />
              </button>
              <button
                type="button"
                aria-label="Edit"
                aria-pressed={!!editing}
                className={`tool ${editing ? "text-accent" : ""}`}
                onClick={() => setEditing(editing ? null : (edits[current.id] ?? NO_EDIT))}
              >
                <SlidersHorizontal />
              </button>
              <button type="button" aria-label="Delete" className="tool" onClick={() => remove(current.id)}>
                <Trash2 />
              </button>
            </>
          ) : (
            <>
              <h1 className="flex-1 font-bold text-[15px]">
                {album?.name ?? (view === "favorites" ? "Favorites" : "Library")}
              </h1>
              <Slider label="Zoom" className="w-28" value={size} onChange={setSize} />
              <button type="button" aria-label="Import" className="tool" onClick={() => fileInput.current?.click()}>
                <Plus />
              </button>
            </>
          )}
        </div>
        {current ? (
          <div className="flex min-h-0 flex-1">
            <div className="relative grid min-h-0 flex-1 place-items-center bg-black/90 p-4">
              <img
                src={fileUrl(current)}
                alt={current.name}
                className="max-h-full max-w-full object-contain transition-transform"
                style={{
                  filter: filterOf(editing ?? edits[current.id]),
                  transform: `rotate(${(editing ?? edits[current.id] ?? NO_EDIT).rotate}deg)`,
                }}
              />
              <button
                type="button"
                aria-label="Previous"
                className="absolute left-3 grid size-8 place-items-center rounded-full bg-black/40 text-white"
                onClick={() => step(-1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                aria-label="Next"
                className="absolute right-3 grid size-8 place-items-center rounded-full bg-black/40 text-white"
                onClick={() => step(1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
            {editing && (
              <aside
                aria-label="Adjust"
                className="flex w-60 shrink-0 flex-col gap-4 border-line border-l p-4 text-[12px]"
              >
                <h2 className="font-semibold text-[13px]">Adjust</h2>
                {(
                  [
                    ["light", "Light"],
                    ["contrast", "Contrast"],
                    ["color", "Color"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="flex flex-col gap-1">
                    <span className="flex justify-between">
                      {label}
                      <span className="text-muted tabular-nums">{Math.round(editing[key] * 100)}</span>
                    </span>
                    <Slider
                      label={label}
                      min={-1}
                      max={1}
                      step={0.01}
                      value={editing[key]}
                      onChange={(v) => setEditing({ ...editing, [key]: v })}
                    />
                  </div>
                ))}
                <label className="flex items-center justify-between">
                  Black & White
                  <input
                    type="checkbox"
                    className="switch"
                    checked={editing.mono}
                    onChange={(e) => setEditing({ ...editing, mono: e.target.checked })}
                  />
                </label>
                <div className="mt-auto flex gap-2">
                  <button
                    type="button"
                    className="btn flex-1"
                    onClick={() => {
                      usePhotos.setState((s) => {
                        const { [current.id]: _gone, ...rest } = s.edits;
                        return { edits: rest };
                      });
                      setEditing(null);
                    }}
                  >
                    Revert
                  </button>
                  <button
                    type="button"
                    className="btn-primary flex-1"
                    onClick={() => {
                      usePhotos.setState((s) => ({ edits: { ...s.edits, [current.id]: editing } }));
                      setEditing(null);
                    }}
                  >
                    Done
                  </button>
                </div>
              </aside>
            )}
          </div>
        ) : (
          <div
            className="min-h-0 flex-1 overflow-y-auto px-4 pb-4"
            onClick={() => setSelected(null)}
            onKeyDown={() => undefined}
          >
            {shown.length === 0 && (
              <p className="mt-20 text-center text-muted">
                {view === "favorites" ? "No Favorites" : "No Photos — drop images here to import"}
              </p>
            )}
            {[...months].map(([label, photos]) => (
              <section key={label}>
                <h2 className="sticky top-0 z-[1] bg-surface/85 py-2 font-bold text-[17px] backdrop-blur">{label}</h2>
                <div
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${cell}px, 1fr))` }}
                >
                  {photos.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      draggable
                      aria-label={n.name}
                      aria-pressed={selected === n.id}
                      className={`relative aspect-square overflow-hidden rounded-[4px] bg-hover ${selected === n.id ? "ring-[3px] ring-accent" : ""}`}
                      onDragStart={(e) => e.dataTransfer.setData("text/x-photo", n.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(n.id);
                      }}
                      onDoubleClick={() => setViewing(n.id)}
                      onContextMenu={(e) => {
                        setSelected(n.id);
                        openContextMenu(e, [
                          {
                            label: favorites.includes(n.id) ? "Unfavorite" : "Favorite",
                            onSelect: () => toggleFavorite(n.id),
                          },
                          { label: "Rotate Clockwise", onSelect: () => rotate(n.id) },
                          {
                            label: "Add to",
                            items: [
                              { label: "New Album", onSelect: () => addAlbum([n.id]) },
                              ...albums.map((a) => ({
                                label: a.name,
                                onSelect: () =>
                                  usePhotos.setState((s) => ({
                                    albums: s.albums.map((x) =>
                                      x.id === a.id && !x.ids.includes(n.id) ? { ...x, ids: [...x.ids, n.id] } : x,
                                    ),
                                  })),
                              })),
                            ],
                          },
                          ...(album
                            ? [
                                {
                                  label: "Remove from Album",
                                  onSelect: () =>
                                    usePhotos.setState((s) => ({
                                      albums: s.albums.map((x) =>
                                        x.id === album.id ? { ...x, ids: x.ids.filter((i) => i !== n.id) } : x,
                                      ),
                                    })),
                                },
                              ]
                            : []),
                          "sep",
                          { label: "Delete Photo", onSelect: () => remove(n.id) },
                        ]);
                      }}
                    >
                      <Photo node={n} className="size-full" />
                      {favorites.includes(n.id) && (
                        <Heart size={12} className="absolute bottom-1 left-1 fill-white text-white drop-shadow" />
                      )}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => importFiles(e.target.files)}
      />
    </div>
  );
}

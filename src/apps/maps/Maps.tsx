import { LocateFixed, MapPin, Minus, PanelLeft, Plus, Search, Star, X } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState, type WheelEvent } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppProps } from "../../os/apps";
import { useIsDark } from "../../os/settings";
import { useCommand, useWindows } from "../../os/windows";

/*
 * A small slippy map on OpenStreetMap's standard tiles: Web Mercator maths, drag to pan, wheel and
 * double-click to zoom, search through Nominatim. No map library and no API key.
 */

const TILE = 256;
const MIN_ZOOM = 2;
const MAX_ZOOM = 19;

interface Place {
  name: string;
  detail: string;
  lat: number;
  lon: number;
}

const usePlaces = create<{ favorites: Place[]; recents: Place[] }>()(
  persist(
    () => ({
      favorites: [
        { name: "Galata Tower", detail: "Beyoğlu, İstanbul", lat: 41.0256, lon: 28.9742 },
        { name: "Apple Park", detail: "Cupertino, California", lat: 37.3349, lon: -122.009 },
        { name: "Eiffel Tower", detail: "Paris, France", lat: 48.8584, lon: 2.2945 },
      ] as Place[],
      recents: [] as Place[],
    }),
    { name: "maps" },
  ),
);

/** World pixel coordinates at a zoom level. */
const project = (lat: number, lon: number, zoom: number) => {
  const scale = TILE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lon + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
};
const unproject = (x: number, y: number, zoom: number) => {
  const scale = TILE * 2 ** zoom;
  const lon = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lon };
};

export default function Maps({ win }: AppProps) {
  const [center, setCenter] = useState({ lat: 41.0256, lon: 28.9742 });
  const [zoom, setZoom] = useState(13);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [sidebar, setSidebar] = useState(true);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [pin, setPin] = useState<Place | null>(null);
  const [error, setError] = useState("");
  const { favorites, recents } = usePlaces();
  const dark = useIsDark();
  const stage = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const c = project(center.lat, center.lon, zoom);
  const left = c.x - size.w / 2;
  const top = c.y - size.h / 2;
  const count = 2 ** zoom;
  const tiles: { key: string; x: number; y: number; url: string }[] = [];
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + size.w) / TILE); tx++)
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + size.h) / TILE); ty++) {
      if (ty < 0 || ty >= count) continue;
      const wrapped = ((tx % count) + count) % count;
      tiles.push({
        key: `${zoom}/${tx}/${ty}`,
        x: tx * TILE - left,
        y: ty * TILE - top,
        url: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png`,
      });
    }

  /** Zooms keeping the point under (px, py) fixed, like the trackpad does. */
  const zoomTo = (next: number, px = size.w / 2, py = size.h / 2) => {
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    if (z === zoom) return;
    const before = unproject(left + px, top + py, zoom);
    const after = project(before.lat, before.lon, z);
    setCenter(unproject(after.x - px + size.w / 2, after.y - py + size.h / 2, z));
    setZoom(z);
  };
  const flyTo = (place: Place, z = 15) => {
    setCenter({ lat: place.lat, lon: place.lon });
    setZoom(z);
    setPin(place);
    setResults(null);
    usePlaces.setState((s) => ({ recents: [place, ...s.recents.filter((r) => r.name !== place.name)].slice(0, 6) }));
  };
  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (pos) => flyTo({ name: "Current Location", detail: "", lat: pos.coords.latitude, lon: pos.coords.longitude }, 15),
      () => setError("Location is not available. Allow location access in the browser to use it."),
    );

  const runSearch = async (text: string) => {
    if (!text.trim()) return setResults(null);
    setError("");
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(text)}`,
      );
      const data = (await res.json()) as { display_name: string; lat: string; lon: string; name?: string }[];
      setResults(
        data.map((d) => {
          const [first, ...rest] = d.display_name.split(", ");
          return {
            name: d.name || first || text,
            detail: rest.slice(0, 3).join(", "),
            lat: Number(d.lat),
            lon: Number(d.lon),
          };
        }),
      );
    } catch {
      setError("Search needs an internet connection.");
    }
  };

  const isFavorite = pin ? favorites.some((f) => f.name === pin.name && f.lat === pin.lat) : false;
  const toggleFavorite = (place: Place) =>
    usePlaces.setState((s) => ({
      favorites: s.favorites.some((f) => f.name === place.name && f.lat === place.lat)
        ? s.favorites.filter((f) => !(f.name === place.name && f.lat === place.lat))
        : [...s.favorites, place],
    }));

  useEffect(() => useWindows.getState().update(win.id, { title: pin?.name ?? "Maps" }), [win.id, pin?.name]);
  useCommand(win.id, (command) => {
    if (command === "zoom-in") zoomTo(zoom + 1);
    if (command === "zoom-out") zoomTo(zoom - 1);
    if (command === "locate") locate();
    if (command === "sidebar") setSidebar((v) => !v);
    if (command === "find") {
      setSidebar(true);
      setTimeout(() => search.current?.focus(), 0);
    }
  });

  const pinAt = pin ? project(pin.lat, pin.lon, zoom) : null;
  const list = (title: string, places: Place[]) =>
    places.length > 0 && (
      <div className="flex flex-col gap-px">
        <h3 className="px-2 pb-0.5 font-semibold text-[11px] text-muted">{title}</h3>
        {places.map((p) => (
          <button
            key={`${p.name}-${p.lat}`}
            type="button"
            className="flex items-center gap-2 rounded-[9px] px-2 py-1 text-left hover:bg-hover"
            onClick={() => flyTo(p)}
          >
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#ff3b30] text-white">
              <MapPin size={13} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px]">{p.name}</span>
              {p.detail && <span className="block truncate text-[11px] text-muted">{p.detail}</span>}
            </span>
          </button>
        ))}
      </div>
    );

  return (
    <div className="relative h-full">
      {sidebar && (
        <nav className="titlebar sidebar sidebar-over inset-y-2 left-2 z-[15] flex w-[260px] flex-col rounded-[18px]">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-[42px] pb-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch(query);
              }}
            >
              <label className="search-field">
                <Search size={14} className="shrink-0" />
                <input
                  ref={search}
                  aria-label="Search Maps"
                  placeholder="Search Maps"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Clear"
                    onClick={() => {
                      setQuery("");
                      setResults(null);
                    }}
                  >
                    <X size={12} />
                  </button>
                )}
              </label>
            </form>
            {error && <p className="px-2 text-[12px] text-red-500">{error}</p>}
            {results ? (
              results.length ? (
                list("Results", results)
              ) : (
                <p className="px-2 text-[12px] text-muted">No results</p>
              )
            ) : (
              <>
                {list("Favorites", favorites)}
                {list("Recents", recents)}
              </>
            )}
          </div>
        </nav>
      )}
      <main className="absolute inset-0">
        <div className="titlebar toolbar absolute inset-x-0 top-0 z-10 gap-2">
          <button
            type="button"
            aria-label="Show Sidebar"
            className="tool glass"
            onClick={() => setSidebar(!sidebar)}
            style={{ marginLeft: sidebar ? 264 : 76 }}
          >
            <PanelLeft />
          </button>
          <span className="flex-1" />
          <button type="button" aria-label="Current Location" className="tool glass" onClick={locate}>
            <LocateFixed />
          </button>
        </div>
        <div
          ref={stage}
          role="application"
          aria-label="Map"
          className={`absolute inset-0 cursor-grab touch-none overflow-hidden bg-[#e8e4da] active:cursor-grabbing ${dark ? "bg-[#1c1d20]" : ""}`}
          onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            setCenter(unproject(d.cx - (e.clientX - d.x), d.cy - (e.clientY - d.y), zoom));
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onWheel={(e: WheelEvent<HTMLDivElement>) => {
            const r = e.currentTarget.getBoundingClientRect();
            if (Math.abs(e.deltaY) < 4) return;
            zoomTo(zoom + (e.deltaY < 0 ? 1 : -1), e.clientX - r.left, e.clientY - r.top);
          }}
          onDoubleClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            zoomTo(zoom + (e.altKey ? -1 : 1), e.clientX - r.left, e.clientY - r.top);
          }}
        >
          {tiles.map((t) => (
            <img
              key={t.key}
              src={t.url}
              alt=""
              draggable={false}
              className="absolute select-none"
              // Dark Mode: inverted and hue-turned tiles read as a night map.
              style={{
                left: t.x,
                top: t.y,
                width: TILE,
                height: TILE,
                filter: dark ? "invert(0.92) hue-rotate(180deg) brightness(0.95) contrast(0.9)" : undefined,
              }}
            />
          ))}
          {pinAt && (
            <span
              className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center"
              style={{ left: pinAt.x - left, top: pinAt.y - top }}
            >
              <span className="mb-1 rounded-[8px] bg-surface px-2 py-1 text-[12px] font-semibold shadow-md">
                {pin?.name}
              </span>
              <span className="grid size-8 place-items-center rounded-full border-2 border-white bg-[#ff3b30] text-white shadow-md">
                <MapPin size={16} />
              </span>
            </span>
          )}
        </div>
        {pin && (
          <div
            className={`glass absolute bottom-4 z-10 flex items-center gap-3 rounded-[18px] p-3 pr-2 ${sidebar ? "left-[284px]" : "left-4"}`}
          >
            <div>
              <p className="font-semibold text-[13px]">{pin.name}</p>
              <p className="text-[11px] text-muted">{pin.detail || `${pin.lat.toFixed(4)}, ${pin.lon.toFixed(4)}`}</p>
            </div>
            <button
              type="button"
              aria-label={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
              className="tool"
              onClick={() => toggleFavorite(pin)}
            >
              <Star className={isFavorite ? "fill-current text-amber-400" : ""} />
            </button>
            <button type="button" aria-label="Close" className="tool" onClick={() => setPin(null)}>
              <X />
            </button>
          </div>
        )}
        <div className="glass absolute right-4 bottom-8 z-10 flex flex-col overflow-hidden rounded-[10px]">
          <button
            type="button"
            aria-label="Zoom In"
            className="grid size-8 place-items-center hover:bg-hover"
            onClick={() => zoomTo(zoom + 1)}
          >
            <Plus size={15} />
          </button>
          <span className="h-px bg-line" />
          <button
            type="button"
            aria-label="Zoom Out"
            className="grid size-8 place-items-center hover:bg-hover"
            onClick={() => zoomTo(zoom - 1)}
          >
            <Minus size={15} />
          </button>
        </div>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="absolute right-1 bottom-1 z-10 rounded bg-surface/80 px-1 text-[10px] text-muted"
        >
          © OpenStreetMap contributors
        </a>
      </main>
    </div>
  );
}

import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  type LucideIcon,
  Plus,
  Sun,
  Wind,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppProps } from "../../os/apps";

/** Forecasts from Open-Meteo (free, no key, CORS enabled). Cities are found with its geocoding API. */

interface City {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

interface Forecast {
  current: {
    temperature_2m: number;
    weather_code: number;
    wind_speed_10m: number;
    relative_humidity_2m: number;
    is_day: number;
  };
  hourly: { time: string[]; temperature_2m: number[]; weather_code: number[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[] };
}

const useWeather = create<{ cities: City[] }>()(
  persist(
    () => ({
      cities: [
        { name: "İstanbul", country: "Türkiye", lat: 41.01, lon: 28.97 },
        { name: "London", country: "United Kingdom", lat: 51.51, lon: -0.13 },
        { name: "Tokyo", country: "Japan", lat: 35.68, lon: 139.69 },
      ] as City[],
    }),
    { name: "weather" },
  ),
);

/** WMO weather codes. */
function describe(code: number): [string, LucideIcon] {
  if (code === 0) return ["Clear", Sun];
  if (code <= 2) return ["Partly Cloudy", CloudSun];
  if (code === 3) return ["Cloudy", Cloud];
  if (code <= 48) return ["Fog", CloudFog];
  if (code <= 57) return ["Drizzle", CloudDrizzle];
  if (code <= 67 || (code >= 80 && code <= 82)) return ["Rain", CloudRain];
  if (code <= 77 || code === 85 || code === 86) return ["Snow", CloudSnow];
  return ["Thunderstorm", CloudLightning];
}

const sky = (code: number, day: boolean) =>
  !day
    ? "from-[#0b1a3a] to-[#28366b]"
    : code === 0
      ? "from-[#2f8cf0] to-[#7cc2ff]"
      : code <= 3
        ? "from-[#5a87b8] to-[#9fbcd8]"
        : "from-[#4f5d6e] to-[#8a97a6]";

const cache = new Map<string, Forecast>();

function useForecast(city: City | undefined) {
  const [data, setData] = useState<Forecast | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!city) return;
    const key = `${city.lat},${city.lon}`;
    const cached = cache.get(key);
    setData(cached ?? null);
    setError("");
    if (cached) return;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m,is_day&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=10`;
    let live = true;
    fetch(url)
      .then((r) => r.json() as Promise<Forecast>)
      .then((json) => {
        cache.set(key, json);
        if (live) setData(json);
      })
      .catch(() => live && setError("Weather needs an internet connection."));
    return () => {
      live = false;
    };
  }, [city]);
  return { data, error };
}

export default function Weather(_: AppProps) {
  const cities = useWeather((s) => s.cities);
  const [index, setIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<City[] | null>(null);
  const city = cities[index] ?? cities[0];
  const { data, error } = useForecast(city);

  const search = async () => {
    if (!query.trim()) return;
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?count=6&name=${encodeURIComponent(query)}`,
      );
      const json = (await res.json()) as {
        results?: { name: string; country: string; latitude: number; longitude: number }[];
      };
      setFound(
        (json.results ?? []).map((r) => ({ name: r.name, country: r.country, lat: r.latitude, lon: r.longitude })),
      );
    } catch {
      setFound([]);
    }
  };

  const hourStart = data
    ? Math.max(
        0,
        data.hourly.time.findIndex((t) => new Date(t).getTime() > Date.now() - 3_600_000),
      )
    : 0;
  const [label, Icon] = describe(data?.current.weather_code ?? 0);
  const lows = data?.daily.temperature_2m_min ?? [];
  const highs = data?.daily.temperature_2m_max ?? [];
  const floor = Math.min(...lows);
  const span = Math.max(...highs) - floor || 1;

  return (
    <div className="flex h-full">
      <nav className="titlebar sidebar m-2 flex w-[230px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-2 pt-[42px] pb-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <input
              aria-label="Search for a city"
              placeholder="Search for a city"
              className="search-field w-full px-2.5"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
          {found ? (
            <>
              {found.length === 0 && <p className="px-2 text-[12px] text-muted">No results</p>}
              {found.map((c) => (
                <button
                  key={`${c.lat},${c.lon}`}
                  type="button"
                  className="flex items-center gap-2 rounded-[9px] px-2 py-1.5 text-left hover:bg-hover"
                  onClick={() => {
                    useWeather.setState((s) => ({ cities: [...s.cities, c] }));
                    setIndex(cities.length);
                    setFound(null);
                    setQuery("");
                  }}
                >
                  <Plus size={13} className="text-accent" />
                  <span className="truncate text-[13px]">
                    {c.name}, <span className="text-muted">{c.country}</span>
                  </span>
                </button>
              ))}
            </>
          ) : (
            cities.map((c, i) => (
              // biome-ignore lint/a11y/useSemanticElements: the card holds its own remove button, so it cannot be a <button>
              <div
                key={`${c.lat},${c.lon}`}
                role="button"
                tabIndex={0}
                className={`group relative flex items-center justify-between rounded-[12px] bg-gradient-to-br p-3 text-white ${sky(3, true)} ${i === index ? "ring-2 ring-accent" : ""}`}
                onClick={() => setIndex(i)}
                onKeyDown={(e) => e.key === "Enter" && setIndex(i)}
              >
                <span>
                  <b className="block text-[14px]">{c.name}</b>
                  <span className="text-[11px] text-white/80">{c.country}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${c.name}`}
                  className="absolute top-1 right-1 hidden size-5 place-items-center rounded-full bg-black/30 group-hover:grid"
                  onClick={(e) => {
                    e.stopPropagation();
                    useWeather.setState((s) => ({ cities: s.cities.filter((_, j) => j !== i) }));
                    setIndex(0);
                  }}
                >
                  <X size={11} />
                </button>
              </div>
            ))
          )}
        </div>
      </nav>
      <main
        className={`flex min-w-0 flex-1 flex-col overflow-y-auto bg-gradient-to-b text-white ${sky(data?.current.weather_code ?? 1, (data?.current.is_day ?? 1) === 1)}`}
      >
        <div className="titlebar toolbar" />
        {!city ? (
          <p className="m-auto">Add a city to see its weather.</p>
        ) : error ? (
          <p className="m-auto text-white/90">{error}</p>
        ) : !data ? (
          <p className="m-auto text-white/80">Loading…</p>
        ) : (
          <div className="flex flex-col items-center gap-5 px-6 pb-6">
            <div className="text-center">
              <h1 className="text-[28px]">{city.name}</h1>
              <p className="font-extralight text-[84px] leading-none">{Math.round(data.current.temperature_2m)}°</p>
              <p className="flex items-center justify-center gap-1.5 text-[15px]">
                <Icon size={16} /> {label}
              </p>
              <p className="text-[14px] text-white/85">
                H:{Math.round(highs[0] ?? 0)}° L:{Math.round(lows[0] ?? 0)}°
              </p>
            </div>
            <section className="w-full max-w-xl rounded-[16px] bg-white/15 p-3 backdrop-blur">
              <h2 className="mb-2 text-[11px] text-white/75 uppercase">Hourly forecast</h2>
              <div className="flex gap-4 overflow-x-auto pb-1">
                {data.hourly.time.slice(hourStart, hourStart + 24).map((t, i) => {
                  const [, HourIcon] = describe(data.hourly.weather_code[hourStart + i] ?? 0);
                  return (
                    <div key={t} className="flex shrink-0 flex-col items-center gap-1.5 text-[12px]">
                      <span>{i === 0 ? "Now" : new Date(t).getHours().toString().padStart(2, "0")}</span>
                      <HourIcon size={18} />
                      <b>{Math.round(data.hourly.temperature_2m[hourStart + i] ?? 0)}°</b>
                    </div>
                  );
                })}
              </div>
            </section>
            <div className="grid w-full max-w-xl grid-cols-[1fr_auto] gap-3">
              <section className="rounded-[16px] bg-white/15 p-3 backdrop-blur">
                <h2 className="mb-1 text-[11px] text-white/75 uppercase">10-day forecast</h2>
                {data.daily.time.map((day, i) => {
                  const [, DayIcon] = describe(data.daily.weather_code[i] ?? 0);
                  const lo = lows[i] ?? 0;
                  const hi = highs[i] ?? 0;
                  return (
                    <div
                      key={day}
                      className="grid grid-cols-[3rem_1.5rem_2rem_1fr_2rem] items-center gap-2 border-white/15 border-t py-1.5 text-[13px] first:border-t-0"
                    >
                      <span>
                        {i === 0
                          ? "Today"
                          : new Date(`${day}T12:00`).toLocaleDateString(undefined, { weekday: "short" })}
                      </span>
                      <DayIcon size={16} />
                      <span className="text-right text-white/70">{Math.round(lo)}°</span>
                      <span className="relative h-1 rounded-full bg-white/20">
                        <span
                          className="absolute h-1 rounded-full bg-gradient-to-r from-[#7dd3fc] to-[#fbbf24]"
                          style={{ left: `${((lo - floor) / span) * 100}%`, width: `${((hi - lo) / span) * 100}%` }}
                        />
                      </span>
                      <span>{Math.round(hi)}°</span>
                    </div>
                  );
                })}
              </section>
              <div className="flex flex-col gap-3">
                <section className="w-36 rounded-[16px] bg-white/15 p-3 backdrop-blur">
                  <h2 className="flex items-center gap-1 text-[11px] text-white/75 uppercase">
                    <Wind size={11} /> Wind
                  </h2>
                  <p className="text-[24px]">{Math.round(data.current.wind_speed_10m)}</p>
                  <p className="text-[11px] text-white/75">km/h</p>
                </section>
                <section className="w-36 rounded-[16px] bg-white/15 p-3 backdrop-blur">
                  <h2 className="flex items-center gap-1 text-[11px] text-white/75 uppercase">
                    <Droplets size={11} /> Humidity
                  </h2>
                  <p className="text-[24px]">{data.current.relative_humidity_2m}%</p>
                </section>
              </div>
            </div>
            <p className="text-[10px] text-white/60">Weather data by Open-Meteo.com</p>
          </div>
        )}
      </main>
    </div>
  );
}

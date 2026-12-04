import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AppProps } from "../../os/apps";
import { notify } from "../../os/notify";
import { Segmented } from "../../ui/Segmented";
import { useClockApp } from "./clockStore";

type Tab = "world" | "alarms" | "stopwatch" | "timers";

const ZONES: [string, string][] = [
  ["Istanbul", "Europe/Istanbul"],
  ["London", "Europe/London"],
  ["New York", "America/New_York"],
  ["Cupertino", "America/Los_Angeles"],
  ["Tokyo", "Asia/Tokyo"],
  ["Sydney", "Australia/Sydney"],
  ["Berlin", "Europe/Berlin"],
  ["Dubai", "Asia/Dubai"],
  ["São Paulo", "America/Sao_Paulo"],
];

function Face({ date, size = 120 }: { date: Date; size?: number }) {
  const h = date.getHours() % 12;
  const m = date.getMinutes();
  const s = date.getSeconds();
  const night = date.getHours() < 6 || date.getHours() >= 19;
  const hand = (deg: number, length: number, width: number, color: string) => (
    <line
      x1="50"
      y1="50"
      x2="50"
      y2={50 - length}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      transform={`rotate(${deg} 50 50)`}
    />
  );
  const fg = night ? "#fff" : "#111";
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <circle cx="50" cy="50" r="48" fill={night ? "#1c1c1e" : "#fff"} stroke="var(--line)" />
      {Array.from({ length: 12 }, (_, i) => (
        <text
          // biome-ignore lint/suspicious/noArrayIndexKey: the twelve hour marks
          key={i}
          x="50"
          y="16"
          fontSize="9"
          textAnchor="middle"
          fill={fg}
          transform={`rotate(${(i + 1) * 30} 50 50) rotate(${-(i + 1) * 30} 50 13)`}
        >
          {i + 1}
        </text>
      ))}
      {hand((h + m / 60) * 30, 24, 3.5, fg)}
      {hand((m + s / 60) * 6, 36, 2.5, fg)}
      {hand(s * 6, 38, 1, "#ff9f0a")}
      <circle cx="50" cy="50" r="2.5" fill="#ff9f0a" />
    </svg>
  );
}

const pad = (n: number) => String(Math.floor(n)).padStart(2, "0");
const stopwatchText = (ms: number) => `${pad(ms / 60000)}:${pad((ms / 1000) % 60)},${pad((ms / 10) % 100)}`;

function Stopwatch() {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const started = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: restarts only when started or stopped
  useEffect(() => {
    if (!running) return;
    started.current = performance.now() - elapsed;
    let raf = 0;
    const tick = () => {
      setElapsed(performance.now() - started.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  const lapTimes = laps.map((t, i) => t - (laps[i - 1] ?? 0));
  return (
    <div className="flex flex-1 flex-col items-center gap-5 pt-6">
      <p className="font-light text-[56px] tabular-nums">{stopwatchText(elapsed)}</p>
      <div className="flex gap-6">
        <button
          type="button"
          className="size-16 rounded-full bg-hover text-[13px]"
          onClick={() => {
            if (running) return setLaps([...laps, elapsed]);
            setElapsed(0);
            setLaps([]);
          }}
        >
          {running ? "Lap" : "Reset"}
        </button>
        <button
          type="button"
          className={`size-16 rounded-full text-[13px] ${running ? "bg-red-500/20 text-red-500" : "bg-green-500/20 text-green-600"}`}
          onClick={() => setRunning(!running)}
        >
          {running ? "Stop" : "Start"}
        </button>
      </div>
      <ol className="w-72 text-[13px] tabular-nums">
        {lapTimes
          .map((t, i) => [i, t] as const)
          .reverse()
          .map(([i, t]) => (
            <li key={i} className="flex justify-between border-line border-b py-1">
              <span>Lap {i + 1}</span>
              <span>{stopwatchText(t)}</span>
            </li>
          ))}
      </ol>
    </div>
  );
}

function Timer() {
  const [minutes, setMinutes] = useState(5);
  const [left, setLeft] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: restarts only when started or paused
  useEffect(() => {
    if (!running || left === null) return;
    const end = Date.now() + left;
    const timer = setInterval(() => {
      const remaining = end - Date.now();
      if (remaining <= 0) {
        setLeft(null);
        setRunning(false);
        notify("clock", "Timer", "Your timer is done.");
      } else setLeft(remaining);
    }, 200);
    return () => clearInterval(timer);
  }, [running]);
  const total = minutes * 60_000;
  const shown = left ?? total;
  return (
    <div className="flex flex-1 flex-col items-center gap-5 pt-4">
      <svg viewBox="0 0 100 100" className="size-52 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r="44" fill="none" stroke="var(--line)" strokeWidth="4" />
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          stroke="#ff9f0a"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${(shown / total) * 276} 276`}
        />
      </svg>
      <p className="-mt-36 mb-16 font-light text-[40px] tabular-nums">
        {pad(shown / 3_600_000)}:{pad((shown / 60000) % 60)}:{pad((shown / 1000) % 60)}
      </p>
      {left === null && (
        <label className="flex items-center gap-2 text-[13px]">
          Minutes
          <input
            type="number"
            min={1}
            max={600}
            aria-label="Minutes"
            className="field w-20"
            value={minutes}
            onChange={(e) => setMinutes(Math.max(1, Number(e.target.value)))}
          />
        </label>
      )}
      <div className="flex gap-6">
        <button
          type="button"
          className="size-16 rounded-full bg-hover text-[13px]"
          onClick={() => {
            setLeft(null);
            setRunning(false);
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          className={`size-16 rounded-full text-[13px] ${running ? "bg-orange-500/20 text-orange-500" : "bg-green-500/20 text-green-600"}`}
          onClick={() => {
            if (left === null) setLeft(total);
            setRunning(!running);
          }}
        >
          {running ? "Pause" : left === null ? "Start" : "Resume"}
        </button>
      </div>
    </div>
  );
}

export default function Clock(_: AppProps) {
  const [tab, setTab] = useState<Tab>("world");
  const [now, setNow] = useState(() => new Date());
  const [adding, setAdding] = useState(false);
  const { cities, alarms } = useClockApp();
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const inZone = (zone: string) => new Date(now.toLocaleString("en-US", { timeZone: zone }));
  const offset = (zone: string) => {
    const hours = Math.round((inZone(zone).getTime() - now.getTime()) / 3_600_000);
    return hours === 0 ? "Today, same time" : `Today, ${hours > 0 ? "+" : ""}${hours} hrs`;
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="titlebar toolbar justify-center pl-[84px]">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "world", label: "World Clock" },
            { value: "alarms", label: "Alarms" },
            { value: "stopwatch", label: "Stopwatch" },
            { value: "timers", label: "Timers" },
          ]}
        />
      </div>
      {tab === "world" && (
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-5">
            {cities.map((city) => {
              const zone = ZONES.find(([name]) => name === city)?.[1] ?? "UTC";
              const local = inZone(zone);
              return (
                <div key={city} className="group relative flex flex-col items-center gap-1 text-center">
                  <Face date={local} />
                  <b className="text-[13px]">{city}</b>
                  <span className="text-[11px] text-muted">{offset(zone)}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${city}`}
                    className="absolute top-0 right-2 hidden size-5 place-items-center rounded-full bg-zinc-500 text-white group-hover:grid"
                    onClick={() => useClockApp.setState((s) => ({ cities: s.cities.filter((c) => c !== city) }))}
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })}
            <div className="grid place-items-center">
              {adding ? (
                <select
                  // biome-ignore lint/a11y/noAutofocus: picking the city is the only step
                  autoFocus
                  aria-label="Add city"
                  className="popup"
                  defaultValue=""
                  onBlur={() => setAdding(false)}
                  onChange={(e) => {
                    useClockApp.setState((s) => ({ cities: [...s.cities, e.target.value] }));
                    setAdding(false);
                  }}
                >
                  <option value="" disabled>
                    Choose a city
                  </option>
                  {ZONES.filter(([name]) => !cities.includes(name)).map(([name]) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              ) : (
                <button
                  type="button"
                  aria-label="Add City"
                  className="grid size-[120px] place-items-center rounded-full border-2 border-line border-dashed text-muted"
                  onClick={() => setAdding(true)}
                >
                  <Plus />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {tab === "alarms" && (
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-3">
          {alarms.map((a) => (
            <div key={a.id} className="flex items-center gap-4 border-line border-b py-3">
              <input
                type="time"
                aria-label="Alarm time"
                className={`bg-transparent font-light text-[34px] tabular-nums outline-none ${a.on ? "" : "text-muted"}`}
                value={a.time}
                onChange={(e) =>
                  useClockApp.setState((s) => ({
                    alarms: s.alarms.map((x) => (x.id === a.id ? { ...x, time: e.target.value, rang: undefined } : x)),
                  }))
                }
              />
              <input
                aria-label="Label"
                className="flex-1 bg-transparent text-[13px] text-muted outline-none"
                value={a.label}
                onChange={(e) =>
                  useClockApp.setState((s) => ({
                    alarms: s.alarms.map((x) => (x.id === a.id ? { ...x, label: e.target.value } : x)),
                  }))
                }
              />
              <input
                type="checkbox"
                className="switch"
                aria-label="Alarm on"
                checked={a.on}
                onChange={(e) =>
                  useClockApp.setState((s) => ({
                    alarms: s.alarms.map((x) => (x.id === a.id ? { ...x, on: e.target.checked } : x)),
                  }))
                }
              />
              <button
                type="button"
                aria-label="Delete alarm"
                className="text-muted hover:text-red-500"
                onClick={() => useClockApp.setState((s) => ({ alarms: s.alarms.filter((x) => x.id !== a.id) }))}
              >
                <X size={14} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="mt-3 flex items-center gap-1 text-[13px] text-accent"
            onClick={() =>
              useClockApp.setState((s) => ({
                alarms: [...s.alarms, { id: crypto.randomUUID(), time: "08:00", label: "Alarm", on: true }],
              }))
            }
          >
            <Plus size={14} /> Add Alarm
          </button>
        </div>
      )}
      {tab === "stopwatch" && <Stopwatch />}
      {tab === "timers" && <Timer />}
    </div>
  );
}

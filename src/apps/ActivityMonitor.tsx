import { Info, OctagonX, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { type AppProps, getApp } from "../os/apps";
import { alert } from "../os/dialogs";
import { formatSize } from "../os/fs";
import { useCommand, useWindows } from "../os/windows";
import { AppIcon } from "../ui/AppIcon";
import { Segmented } from "../ui/Segmented";

/*
 * Activity Monitor for this "machine": each running app is a process. Frame rate, JS heap, DOM size and
 * network transfer are measured from the browser; how that load splits between apps is estimated from
 * their windows' DOM, since a page cannot measure per-component CPU.
 */

type Tab = "cpu" | "memory" | "energy" | "network";

interface Proc {
  pid: number;
  name: string;
  appId?: string;
  cpu: number;
  memory: number;
  threads: number;
  energy: number;
  sent: number;
  received: number;
}

/** Background processes every Mac has; their load is a small, steady share. */
const SYSTEM = ["kernel_task", "WindowServer", "launchd", "Dock", "SystemUIServer", "Spotlight", "loginwindow"];

function useMetrics() {
  const [metrics, setMetrics] = useState({ fps: 60, load: 0, heap: 0, heapLimit: 0, dom: 0, net: 0, requests: 0 });
  const [history, setHistory] = useState<number[]>([]);
  useEffect(() => {
    let frames = 0;
    let raf = 0;
    let last = performance.now();
    let longest = 0;
    let prevFrame = last;
    const loop = (now: number) => {
      frames++;
      longest = Math.max(longest, now - prevFrame);
      prevFrame = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const timer = setInterval(() => {
      const now = performance.now();
      const fps = Math.round((frames * 1000) / (now - last));
      // Busy-ness from dropped frames and the longest frame, as a 0–100 "CPU" figure.
      const load = Math.min(
        100,
        Math.max(2, (1 - fps / 60) * 100 + Math.max(0, longest - 17) * 1.5 + Math.random() * 4),
      );
      frames = 0;
      longest = 0;
      last = now;
      const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } })
        .memory;
      const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      setMetrics({
        fps,
        load,
        heap: memory?.usedJSHeapSize ?? 0,
        heapLimit: memory?.jsHeapSizeLimit ?? 0,
        dom: document.getElementsByTagName("*").length,
        net: resources.reduce((sum, r) => sum + (r.transferSize || 0), 0),
        requests: resources.length,
      });
      setHistory((h) => [...h.slice(-59), load]);
    }, 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
    };
  }, []);
  return { metrics, history };
}

const COLUMNS: Record<Tab, [string, (p: Proc) => string, (p: Proc) => number][]> = {
  cpu: [
    ["% CPU", (p) => p.cpu.toFixed(1), (p) => p.cpu],
    ["Threads", (p) => String(p.threads), (p) => p.threads],
    ["PID", (p) => String(p.pid), (p) => -p.pid],
  ],
  memory: [
    ["Memory", (p) => formatSize(p.memory), (p) => p.memory],
    ["Threads", (p) => String(p.threads), (p) => p.threads],
    ["PID", (p) => String(p.pid), (p) => -p.pid],
  ],
  energy: [
    ["Energy Impact", (p) => p.energy.toFixed(1), (p) => p.energy],
    ["App Nap", (p) => (p.appId && p.cpu < 1 ? "Yes" : "No"), () => 0],
  ],
  network: [
    ["Sent Bytes", (p) => formatSize(p.sent), (p) => p.sent],
    ["Rcvd Bytes", (p) => formatSize(p.received), (p) => p.received],
    ["PID", (p) => String(p.pid), (p) => -p.pid],
  ],
};

export default function ActivityMonitor({ win }: AppProps) {
  const [tab, setTab] = useState<Tab>("cpu");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [sort, setSort] = useState(0);
  const { metrics, history } = useMetrics();
  const winKeys = useWindows(useShallow((s) => s.wins.map((w) => `${w.id} ${w.appId}`)));
  const wins = winKeys.map((k) => {
    const [id = "", appId = ""] = k.split(" ");
    return { id, appId };
  });
  const jitter = useRef(new Map<string, number>());

  // One process per running app, sharing the measured load by how much of the page each app's windows are.
  const apps = [...new Set(wins.map((w) => w.appId))];
  const weights = apps.map((appId) => {
    let nodes = 0;
    for (const w of wins.filter((x) => x.appId === appId))
      nodes += document.querySelector(`[data-win="${w.id}"]`)?.getElementsByTagName("*").length ?? 50;
    return nodes;
  });
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const heap = metrics.heap || metrics.dom * 2400;
  const procs: Proc[] = [
    ...apps.map((appId, i) => {
      const share = (weights[i] ?? 0) / total;
      const wobble = (jitter.current.get(appId) ?? Math.random()) * 0.4 + 0.8;
      jitter.current.set(appId, Math.random());
      const cpu = metrics.load * 0.7 * share * wobble;
      return {
        pid: 301 + i,
        name: getApp(appId).name,
        appId,
        cpu,
        memory: Math.round(heap * 0.6 * share) + 18_000_000,
        threads: 4 + Math.round(share * 20),
        energy: cpu * 0.8,
        sent: appId === "safari" || appId === "maps" ? Math.round(metrics.net * 0.02) : 0,
        received:
          appId === "safari" || appId === "maps" ? Math.round(metrics.net * 0.4 * share + metrics.net * 0.1) : 0,
      };
    }),
    ...SYSTEM.map((name, i) => {
      const cpu =
        name === "WindowServer"
          ? metrics.load * 0.25
          : name === "kernel_task"
            ? 1.2 + Math.random()
            : Math.random() * 0.4;
      return {
        pid: i === 2 ? 1 : 80 + i * 17,
        name,
        cpu,
        memory: [520, 180, 12, 64, 40, 96, 30][i] ?? 20,
        threads: [220, 18, 4, 6, 5, 9, 4][i] ?? 4,
        energy: cpu * 0.5,
        sent: 0,
        received: name === "Spotlight" ? 2048 : 0,
      };
    }).map((p) => ({ ...p, memory: p.memory * 1_000_000 })),
  ];
  const [, , by] = COLUMNS[tab][sort] ?? COLUMNS[tab][0] ?? ["", () => "", () => 0];
  const rows = procs
    .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (by ? by(b) - by(a) : 0));
  const chosen = procs.find((p) => p.name === selected);

  const quit = async () => {
    if (!chosen) return;
    if (!chosen.appId) {
      await alert(win.id, {
        title: `“${chosen.name}” is a system process.`,
        message: "System processes cannot be quit.",
      });
      return;
    }
    const app = chosen.appId;
    const answer = await alert(win.id, {
      title: "Are you sure you want to quit this process?",
      message: `Do you really want to quit “${chosen.name}”?`,
      iconApp: app,
      buttons: [
        { label: "Force Quit", role: "destructive" },
        { label: "Cancel", role: "cancel" },
        { label: "Quit", role: "default" },
      ],
    });
    // Buttons: 0 Force Quit, 1 Cancel, 2 Quit. Quit asks about unsaved documents; Force Quit does not.
    if (answer.button === 2) useWindows.getState().quit(app);
    if (answer.button === 0)
      for (const w of useWindows.getState().wins.filter((x) => x.appId === app)) useWindows.getState().close(w.id);
  };

  useCommand(win.id, (command) => {
    if (command.startsWith("tab:")) {
      setTab(command.slice(4) as Tab);
      setSort(0);
    }
    if (command === "kill") quit();
  });

  const footer: Record<Tab, [string, string][]> = {
    cpu: [
      ["System", `${(metrics.load * 0.3).toFixed(1)}%`],
      ["User", `${(metrics.load * 0.7).toFixed(1)}%`],
      ["Idle", `${(100 - metrics.load).toFixed(1)}%`],
      ["Frame rate", `${metrics.fps} fps`],
    ],
    memory: [
      ["JS heap used", metrics.heap ? formatSize(metrics.heap) : "Not reported"],
      ["Heap limit", metrics.heapLimit ? formatSize(metrics.heapLimit) : "—"],
      ["DOM nodes", metrics.dom.toLocaleString()],
      ["Windows", String(wins.length)],
    ],
    energy: [
      ["Energy impact", (metrics.load * 0.6).toFixed(1)],
      ["Apps running", String(apps.length)],
      ["Frame rate", `${metrics.fps} fps`],
    ],
    network: [
      ["Data received", formatSize(metrics.net)],
      ["Requests", String(metrics.requests)],
      ["Status", navigator.onLine ? "Online" : "Offline"],
    ],
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="titlebar toolbar gap-2 pl-[84px]">
        <button type="button" aria-label="Quit Process" className="tool" disabled={!chosen} onClick={quit}>
          <OctagonX />
        </button>
        <button
          type="button"
          aria-label="Inspect"
          className="tool"
          disabled={!chosen?.appId}
          onClick={() => chosen?.appId && useWindows.getState().open(chosen.appId)}
        >
          <Info />
        </button>
        <div className="flex flex-1 justify-center">
          <Segmented
            value={tab}
            onChange={(t) => {
              setTab(t);
              setSort(0);
            }}
            options={[
              { value: "cpu", label: "CPU" },
              { value: "memory", label: "Memory" },
              { value: "energy", label: "Energy" },
              { value: "network", label: "Network" },
            ]}
          />
        </div>
        <label className="search-field w-40">
          <Search size={14} className="shrink-0" />
          <input
            aria-label="Search processes"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <table className="w-full text-[12px] tabular-nums">
          <thead className="sticky top-0 bg-surface text-left text-[11px] text-muted shadow-[0_0.5px_0_var(--line)]">
            <tr>
              <th className="py-1 pl-4 font-normal">Process Name</th>
              {COLUMNS[tab].map(([label], i) => (
                <th key={label} className="w-28 pr-4 text-right font-normal">
                  <button
                    type="button"
                    className={i === sort ? "font-semibold text-fg" : ""}
                    onClick={() => setSort(i)}
                  >
                    {label} {i === sort ? "▾" : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr
                key={p.name}
                aria-selected={p.name === selected}
                className={`h-6 ${p.name === selected ? "bg-accent text-white" : "even:bg-black/[0.03] dark:even:bg-white/[0.04]"}`}
                onClick={() => setSelected(p.name)}
                onDoubleClick={() => p.appId && useWindows.getState().open(p.appId)}
              >
                <td className="pl-4">
                  <span className="flex items-center gap-2">
                    <span className="size-4">{p.appId ? <AppIcon app={getApp(p.appId)} /> : null}</span>
                    {p.name}
                  </span>
                </td>
                {COLUMNS[tab].map(([label, show]) => (
                  <td key={label} className="pr-4 text-right">
                    {show(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer className="flex h-24 shrink-0 items-center gap-6 border-line border-t px-5 text-[12px]">
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5">
          {footer[tab].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}:</dt>
              <dd className="text-right tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <figure className="ml-auto flex h-16 w-64 flex-col">
          <figcaption className="text-center text-[10px] text-muted">
            {tab === "memory" ? "Memory Pressure" : "CPU Load"}
          </figcaption>
          <svg
            viewBox="0 0 60 40"
            preserveAspectRatio="none"
            className="flex-1 rounded-[4px] bg-black"
            aria-hidden="true"
          >
            {history.map((v, i) => {
              const h =
                tab === "memory"
                  ? Math.min(40, (metrics.heap / (metrics.heapLimit || metrics.heap * 4 || 1)) * 40 + 4)
                  : (v / 100) * 40;
              return (
                <rect
                  // biome-ignore lint/suspicious/noArrayIndexKey: one bar per sampled second
                  key={i}
                  x={i + 60 - history.length}
                  y={40 - h}
                  width="0.8"
                  height={h}
                  fill={tab === "memory" ? "#34c759" : i % 2 ? "#ff453a" : "#30d158"}
                />
              );
            })}
          </svg>
        </figure>
      </footer>
    </div>
  );
}

import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type AppProps, getApp } from "../../os/apps";
import { HOME, useFs } from "../../os/fs";
import { useSettings } from "../../os/settings";
import { openNode, useCommand, useWindows } from "../../os/windows";
import { complete, type Process, run } from "./commands";

/** Terminal profiles (View → Profile), named after macOS Terminal's own. */
const PROFILES = {
  basic: { bg: "#ffffff", fg: "#1d1d1f", caret: "#1d1d1f", bar: "#ececec" },
  pro: { bg: "#1e1e1e", fg: "#e7e7e7", caret: "#e7e7e7", bar: "#2a2a2c" },
  homebrew: { bg: "#000000", fg: "#28fe14", caret: "#28fe14", bar: "#1a1a1a" },
  ocean: { bg: "#224fbc", fg: "#ffffff", caret: "#ffffff", bar: "#1d43a0" },
} as const;
type Profile = keyof typeof PROFILES;

/** `ps` lists every window as a process; pids follow window order so they stay stable while it is open. */
const processes = (): Process[] =>
  useWindows.getState().wins.map((w, i) => ({ pid: 301 + i, name: getApp(w.appId).name, title: w.title }));

function kill(pid: number) {
  const win = useWindows.getState().wins[pid - 301];
  if (!win) return false;
  useWindows.getState().close(win.id);
  return true;
}

interface SessionProps {
  user: string;
  active: boolean;
  fontSize: number;
  profile: Profile;
  clearSignal: number;
  onCwd: (name: string) => void;
}

/** One shell: its own working folder, scrollback and history. Inactive tabs stay mounted. */
function Session({ user, active, fontSize, profile, clearSignal, onCwd }: SessionProps) {
  const [cwd, setCwd] = useState(HOME);
  const [lines, setLines] = useState(() => [`Last login: ${new Date().toString().slice(0, 24)} on ttys000`]);
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(0);
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // A deleted working directory falls back to home, as the cwd node no longer resolves.
  const dirName = useFs((s) => s.nodes[cwd]?.name);
  const dir = dirName === undefined ? HOME : cwd;
  const shown = dir === HOME ? "~" : (dirName ?? "~");
  const prompt = `${user}@macbook ${shown} %`;
  const colors = PROFILES[profile];

  // Block body on purpose: newer browsers return a Promise from scrollIntoView, which React would treat as a cleanup.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever new output is appended
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lines]);
  useEffect(() => {
    if (active) onCwd(shown);
  }, [active, shown, onCwd]);
  useEffect(() => {
    if (active) inputRef.current?.focus();
  }, [active]);
  // ⌘K clears only the tab that is showing when it is pressed.
  const handledClear = useRef(clearSignal);
  useEffect(() => {
    if (clearSignal !== handledClear.current && active) setLines([]);
    handledClear.current = clearSignal;
  }, [clearSignal, active]);

  const submit = () => {
    const output = [`${prompt} ${input}`];
    const nextHistory = input.trim() ? [...history, input] : history;
    let cleared = false;
    run(input, {
      cwd: dir,
      user,
      history: nextHistory,
      setCwd,
      print: (text) => output.push(text),
      clear: () => {
        cleared = true;
      },
      open: openNode,
      launch: (appId) => useWindows.getState().open(appId),
      processes,
      kill,
    });
    setLines((prev) => (cleared ? [] : [...prev, ...output]));
    setHistory(nextHistory);
    setCursor(nextHistory.length);
    setInput("");
  };

  const recall = (index: number) => {
    if (index < 0 || index > history.length) return;
    setCursor(index);
    setInput(history[index] ?? "");
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") submit();
    else if (e.key === "ArrowUp") recall(cursor - 1);
    else if (e.key === "ArrowDown") recall(cursor + 1);
    else if (e.key === "Tab") {
      const result = complete(input, dir);
      setInput(result.line);
      if (result.options.length) setLines((prev) => [...prev, `${prompt} ${input}`, result.options.join("  ")]);
    } else if (e.key === "c" && e.ctrlKey) {
      setLines((prev) => [...prev, `${prompt} ${input}^C`]);
      setInput("");
    } else if (e.key === "l" && e.ctrlKey) setLines([]);
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="log"
      hidden={!active}
      className="h-full overflow-y-auto px-2.5 py-2 font-mono"
      style={{ background: colors.bg, color: colors.fg, fontSize, lineHeight: `${Math.round(fontSize * 1.42)}px` }}
      onMouseUp={() => !getSelection()?.toString() && inputRef.current?.focus()}
    >
      {lines.map((line, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the log is append-only, so positions are stable
        <pre key={i} className="whitespace-pre-wrap break-all">
          {line}
        </pre>
      ))}
      <div ref={endRef} className="flex gap-2">
        <span className="shrink-0">{prompt}</span>
        <input
          ref={inputRef}
          aria-label="Command"
          spellCheck={false}
          autoComplete="off"
          className="flex-1 bg-transparent outline-none"
          style={{ caretColor: colors.caret }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
    </div>
  );
}

const DEFAULT_FONT = 12;

export default function Terminal({ win }: AppProps) {
  const user = useSettings((s) => s.userName.toLowerCase().replace(/\s+/g, "")) || "guest";
  const [tabs, setTabs] = useState(() => [{ id: crypto.randomUUID(), cwd: "~" }]);
  const [active, setActive] = useState(0);
  const [fontSize, setFontSize] = useState(DEFAULT_FONT);
  const [profile, setProfile] = useState<Profile>("pro");
  const [clearSignal, setClearSignal] = useState(0);
  const update = useWindows((s) => s.update);
  const current = tabs[active] ?? tabs[0];

  const closeTab = (index: number) => {
    if (tabs.length === 1) return useWindows.getState().requestClose(win.id);
    setTabs(tabs.filter((_, i) => i !== index));
    setActive(Math.max(0, active >= index ? active - 1 : active));
  };

  useCommand(win.id, (command) => {
    if (command === "clear") setClearSignal((n) => n + 1);
    else if (command === "new-tab") {
      setTabs([...tabs, { id: crypto.randomUUID(), cwd: "~" }]);
      setActive(tabs.length);
    } else if (command === "close-tab") closeTab(active);
    else if (command === "tab-prev") setActive((active - 1 + tabs.length) % tabs.length);
    else if (command === "tab-next") setActive((active + 1) % tabs.length);
    else if (command === "font-bigger") setFontSize((f) => Math.min(28, f + 1));
    else if (command === "font-smaller") setFontSize((f) => Math.max(8, f - 1));
    else if (command === "font-reset") setFontSize(DEFAULT_FONT);
    else if (command.startsWith("profile:")) setProfile(command.slice(8) as Profile);
  });

  // macOS Terminal titles windows with the folder, the shell and the grid size in character cells.
  const cols = Math.floor((win.w - 24) / (fontSize * 0.6));
  const rows = Math.floor((win.h - 44) / (fontSize * 1.42));
  const title = `${user} — ${current?.cwd ?? "~"} — -zsh — ${cols}×${rows}`;
  useEffect(() => update(win.id, { title }), [update, win.id, title]);

  const colors = PROFILES[profile];
  return (
    <div className="flex h-full flex-col" style={{ background: colors.bg }}>
      {tabs.length > 1 && (
        <div className="flex h-7 shrink-0 gap-px text-[12px]" style={{ background: colors.bar, color: colors.fg }}>
          {tabs.map((tab, i) => (
            <div
              key={tab.id}
              role="tab"
              tabIndex={0}
              aria-selected={i === active}
              className={`group relative flex min-w-0 flex-1 items-center justify-center px-6 ${i === active ? "" : "opacity-60"}`}
              style={{ background: i === active ? colors.bg : undefined }}
              onClick={() => setActive(i)}
              onKeyDown={(e) => e.key === "Enter" && setActive(i)}
            >
              <button
                type="button"
                aria-label="Close Tab"
                className="absolute left-1.5 hidden rounded p-0.5 hover:bg-white/15 group-hover:block"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(i);
                }}
              >
                <X size={11} />
              </button>
              <span className="truncate">{tab.cwd} — zsh</span>
            </div>
          ))}
          <button
            type="button"
            aria-label="New Tab"
            className="grid w-7 shrink-0 place-items-center opacity-70 hover:opacity-100"
            onClick={() => {
              setTabs([...tabs, { id: crypto.randomUUID(), cwd: "~" }]);
              setActive(tabs.length);
            }}
          >
            <Plus size={13} />
          </button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        {tabs.map((tab, i) => (
          <Session
            key={tab.id}
            user={user}
            active={i === active}
            fontSize={fontSize}
            profile={profile}
            clearSignal={clearSignal}
            onCwd={(cwd) => setTabs((all) => all.map((t) => (t.id === tab.id && t.cwd !== cwd ? { ...t, cwd } : t)))}
          />
        ))}
      </div>
    </div>
  );
}

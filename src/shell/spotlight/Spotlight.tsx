import {
  AppWindow,
  ClipboardList,
  Files,
  LayoutGrid,
  List,
  type LucideIcon,
  Search,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { type Action, quickKeyOf } from "../../os/actions";
import { type AppCategory, getApp } from "../../os/apps";
import { type Clip, copyText, freshClips, useClips } from "../../os/clipboard";
import { displayName, prettyPath, useFs } from "../../os/fs";
import { activateApp, cmdHeld } from "../../os/hotkeys";
import { timeOf } from "../../os/locale";
import { fuzzyScore } from "../../os/search";
import { useSettings } from "../../os/settings";
import { type SpotlightMode, useSystem } from "../../os/system";
import { openNode, useWindows } from "../../os/windows";
import { AppIcon } from "../../ui/AppIcon";
import { NodeGlyph } from "../../ui/FileIcon";
import { APP_COLUMNS, AppsView, Chip, findApps } from "./AppsView";
import { actionResult, isSearchable, matchActions, type Result, useResults } from "./results";

type Browse = Exclude<SpotlightMode, "all">;

const MODES: Record<Browse, { name: string; icon: LucideIcon; placeholder: string }> = {
  apps: { name: "Applications", icon: AppWindow, placeholder: "Search Applications" },
  files: { name: "Files", icon: Files, placeholder: "Search Files" },
  actions: { name: "Actions", icon: Zap, placeholder: "Search Actions" },
  clipboard: { name: "Clipboard", icon: ClipboardList, placeholder: "Search Clipboard" },
};
const BROWSE = Object.keys(MODES) as Browse[];

const FILE_KINDS: Record<string, (mime: string, dir: boolean) => boolean> = {
  All: () => true,
  Folders: (_, dir) => dir,
  Documents: (mime, dir) => !dir && /^(text|application)\//.test(mime),
  Images: (mime) => mime.startsWith("image/"),
  Audio: (mime) => mime.startsWith("audio/"),
};

/** The text field that was being typed in when Spotlight opened; a chosen clip is pasted back there. */
function editableBefore() {
  const el = document.activeElement;
  const editable =
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && /^(text|search|email|url|tel|)$/.test(el.type)) ||
    (el instanceof HTMLElement && el.isContentEditable);
  return editable ? (el as HTMLElement) : null;
}

/** A row in any of Spotlight's lists. */
function Row({
  result,
  active,
  trailing,
  onHover,
  onRun,
}: {
  result: Result;
  active: boolean;
  trailing?: ReactNode;
  onHover: () => void;
  onRun: () => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <li
      ref={ref}
      className={`flex items-center rounded-[14px] ${active ? "bg-black/[0.09] dark:bg-white/[0.14]" : ""}`}
      onMouseMove={onHover}
    >
      <button
        type="button"
        aria-current={active}
        className="flex h-[48px] min-w-0 flex-1 items-center gap-3 px-2.5 text-left"
        onClick={onRun}
      >
        <span className="size-8 shrink-0">{result.icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px]">{result.title}</span>
          <span className="block truncate text-[12px] text-muted">{result.subtitle}</span>
        </span>
        {active && !trailing && <span className="pr-1 text-muted">↩</span>}
      </button>
      {trailing}
    </li>
  );
}

/** An action's quick key; clicking it lets the person type their own. */
function QuickKey({ action }: { action: Action }) {
  const keys = useSettings((s) => s.quickKeys);
  const [editing, setEditing] = useState(false);
  const value = quickKeyOf(action, keys);
  const save = (key: string) => {
    setEditing(false);
    if (key) useSettings.getState().set({ quickKeys: { ...keys, [action.id]: key } });
  };
  if (editing)
    return (
      <input
        // biome-ignore lint/a11y/noAutofocus: opened by clicking the key it edits
        autoFocus
        aria-label={`Quick key for ${action.name}`}
        maxLength={4}
        className="field mr-3 w-14 text-center font-mono text-xs"
        placeholder={value}
        onBlur={(e) => save(e.target.value.trim().toLowerCase())}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") save(e.currentTarget.value.trim().toLowerCase());
          if (e.key === "Escape") setEditing(false);
        }}
      />
    );
  return (
    <button
      type="button"
      title="Change quick key"
      className="mr-3 rounded-[7px] bg-black/[0.07] px-2 py-0.5 font-mono text-muted text-xs hover:text-fg dark:bg-white/[0.12]"
      onClick={() => setEditing(true)}
    >
      {value}
    </button>
  );
}

/** The search field turned into an action's form: one inline input per field, Return to go on. */
function ActionForm({ action, onCancel, onDone }: { action: Action; onCancel: () => void; onDone: () => void }) {
  const fields = action.fields ?? [];
  const [values, setValues] = useState<Record<string, string>>({});
  const [at, setAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState(-1);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const field = fields[at];
  const typed = (field && values[field.key]) ?? "";
  const options = (field?.suggest?.() ?? [])
    .filter((o) => o !== typed && (!typed || fuzzyScore(typed, o) !== null))
    .slice(0, 6);

  useEffect(() => inputs.current[at]?.focus(), [at]);

  const submit = (all: Record<string, string>) => {
    const missing = fields.findIndex((f) => !f.optional && !all[f.key]?.trim());
    if (missing >= 0) return setAt(missing);
    const problem = action.run(all);
    if (problem) return setError(problem);
    onDone();
  };
  /** Return fills in the highlighted suggestion, then moves to the next field or runs the action. */
  const next = (choice?: string) => {
    if (!field) return;
    const all = choice === undefined ? values : { ...values, [field.key]: choice };
    setValues(all);
    setPick(-1);
    if (at < fields.length - 1) setAt(at + 1);
    else submit(all);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") next(options[pick]);
    else if (e.key === "ArrowDown") setPick((i) => Math.min(options.length - 1, i + 1));
    else if (e.key === "ArrowUp") setPick((i) => Math.max(-1, i - 1));
    else if (e.key === "Backspace" && !e.currentTarget.value) {
      if (at === 0) onCancel();
      else setAt(at - 1);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <>
      <div className="flex h-14 items-center gap-2 px-3">
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-accent py-1 pr-3 pl-2 font-medium text-white">
          <action.icon size={15} />
          {action.name}
        </span>
        {fields.map((f, i) => (
          <input
            key={f.key}
            ref={(el) => {
              inputs.current[i] = el;
            }}
            aria-label={f.placeholder}
            placeholder={f.placeholder}
            className={`h-8 min-w-0 rounded-full px-3 text-[14px] outline-none placeholder:text-muted ${i === at ? "bg-black/[0.08] dark:bg-white/[0.14]" : "bg-transparent"} ${i === fields.length - 1 || f.key === "text" ? "flex-[2]" : "flex-1"}`}
            value={values[f.key] ?? ""}
            onFocus={() => setAt(i)}
            onChange={(e) => {
              setValues({ ...values, [f.key]: e.target.value });
              setError(null);
              setPick(-1);
            }}
            onKeyDown={onKeyDown}
          />
        ))}
        <button type="button" aria-label="Cancel action" className="text-muted hover:text-fg" onClick={onCancel}>
          <X size={16} />
        </button>
      </div>
      {error && <p className="border-line border-t px-4 py-2.5 text-[#ff3b30]">{error}</p>}
      {options.length > 0 && (
        <ul aria-label="Suggestions" className="border-line border-t p-1.5">
          {options.map((option, i) => (
            <li key={option}>
              <button
                type="button"
                className={`h-8 w-full rounded-[10px] px-3 text-left text-[14px] ${i === pick ? "bg-black/[0.09] dark:bg-white/[0.14]" : ""}`}
                onMouseMove={() => setPick(i)}
                onClick={() => next(option)}
              >
                {option}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const clipTime = (t: number) => timeOf(t);

const clipResult = (clip: Clip, paste: (text: string) => void): Result => ({
  key: clip.id,
  title: clip.text.replace(/\s+/g, " ").trim(),
  subtitle: `${getApp(clip.appId).name} · ${clipTime(clip.at)}`,
  icon: <AppIcon app={getApp(clip.appId)} />,
  score: clip.at,
  group: "Clipboard",
  run: () => paste(clip.text),
});

/** Results for a list view: everything, or the files, actions or clips that match. */
function useRows(mode: SpotlightMode, query: string, kind: string, paste: (text: string) => void): Result[] {
  const everything = useResults(mode === "all" ? query : "");
  const nodes = useFs((s) => s.nodes);
  const keys = useSettings((s) => s.quickKeys);
  const hours = useSettings((s) => s.clipboardHours);
  const clips = useClips((s) => s.clips);
  const q = query.trim();
  if (mode === "all") return everything;
  if (mode === "actions") return matchActions(query, keys).map(({ action, score }) => actionResult(action, score));
  if (mode === "clipboard")
    return freshClips(clips, hours)
      .filter((c) => c.text.toLowerCase().includes(q.toLowerCase()))
      .map((c) => clipResult(c, paste));
  if (mode === "files")
    return Object.values(nodes)
      .filter((n) => isSearchable(n) && FILE_KINDS[kind]?.(n.mime, n.kind === "dir"))
      .map((node) => ({ node, score: q ? fuzzyScore(q, node.name) : node.modifiedAt }))
      .filter((m): m is { node: (typeof m)["node"]; score: number } => m.score !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map(({ node, score }) => ({
        key: node.id,
        title: displayName(node),
        subtitle: prettyPath(nodes, node.parentId ?? node.id),
        icon: <NodeGlyph node={node} />,
        score,
        group: "Files",
        run: () => openNode(node.id),
      }));
  return [];
}

function Panel() {
  const mode = useSystem((s) => s.spotlight);
  const close = useSystem((s) => s.closeOverlay);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [category, setCategory] = useState<AppCategory | null>(null);
  const [kind, setKind] = useState("All");
  const [list, setList] = useState(false);
  const [form, setForm] = useState<Action | null>(null);
  const [target] = useState(editableBefore);
  const input = useRef<HTMLInputElement>(null);

  const setMode = (next: SpotlightMode) => {
    useSystem.setState({ spotlight: next });
    setActive(0);
    setCategory(null);
    setKind("All");
    input.current?.focus();
  };
  const paste = (text: string) => {
    copyText(text);
    if (!target?.isConnected) return;
    // After Spotlight has gone and given focus back.
    requestAnimationFrame(() => {
      target.focus();
      document.execCommand("insertText", false, text);
    });
  };
  const rows = useRows(mode, query, kind, paste);
  const apps = mode === "apps" ? findApps(query, category) : [];
  const count = mode === "apps" ? apps.length : rows.length;

  const runRow = (result: Result | undefined) => {
    if (!result) return;
    if (result.action?.fields) return setForm(result.action);
    close();
    result.run();
  };
  const runActive = () => {
    if (mode !== "apps") return runRow(rows[active]);
    const app = apps[active];
    if (!app) return;
    close();
    activateApp(app.id);
  };
  const move = (delta: number) => setActive((i) => Math.max(0, Math.min(count - 1, i + delta)));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const grid = mode === "apps" && !list;
    // Browsers keep Ctrl+1…4 for their own tabs, so Alt works as well.
    const shortcut = (cmdHeld(e) || e.altKey) && /^Digit[1-4]$/.test(e.code);
    if (shortcut) setMode(BROWSE[Number(e.code.slice(5)) - 1] ?? "all");
    else if (e.key === "ArrowDown") move(grid ? APP_COLUMNS : 1);
    else if (e.key === "ArrowUp") move(grid ? -APP_COLUMNS : -1);
    else if (e.key === "ArrowRight" && grid && !query) move(1);
    else if (e.key === "ArrowLeft" && grid && !query) move(-1);
    else if (e.key === "Enter") runActive();
    else if (e.key === "Tab" && rows[active]?.action?.fields) runRow(rows[active]);
    else if (e.key === "Backspace" && !query && mode !== "all") setMode("all");
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const current = mode === "all" ? null : MODES[mode];
  const idle = mode === "all" && !query && !form;
  const FieldIcon = current?.icon ?? Search;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
      className="fixed top-[18vh] left-1/2 z-[2001] flex w-[680px] max-w-[92vw] -translate-x-1/2 items-start gap-2.5"
    >
      <div className="spotlight-glass min-w-0 flex-1 overflow-hidden rounded-[28px]">
        {form ? (
          <ActionForm action={form} onCancel={() => setForm(null)} onDone={close} />
        ) : (
          <label className="flex h-14 items-center gap-3 px-[18px]">
            <FieldIcon size={20} className="shrink-0 text-muted" strokeWidth={2.25} />
            <input
              ref={input}
              // biome-ignore lint/a11y/noAutofocus: Spotlight exists to receive typing
              autoFocus
              aria-label="Spotlight Search"
              placeholder={current?.placeholder ?? "Spotlight Search"}
              className="min-w-0 flex-1 bg-transparent text-[21px] outline-none placeholder:text-muted"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
            />
            {mode === "apps" && (
              <button
                type="button"
                aria-label={list ? "View as Grid" : "View as List"}
                title={list ? "View as Grid" : "View as List"}
                className="tool"
                onClick={() => {
                  setList(!list);
                  setActive(0);
                }}
              >
                {list ? <LayoutGrid /> : <List />}
              </button>
            )}
            {mode === "clipboard" && rows.length > 0 && (
              <button
                type="button"
                aria-label="Clear clipboard history"
                title="Clear clipboard history"
                className="tool"
                onClick={() => useClips.setState({ clips: [] })}
              >
                <Trash2 />
              </button>
            )}
          </label>
        )}
        {!form && mode === "apps" && (
          <AppsView
            query={query}
            category={category}
            onCategory={(c) => {
              setCategory(c);
              setActive(0);
            }}
            list={list}
            active={active}
            onActive={setActive}
          />
        )}
        {!form && mode === "files" && (
          <div className="flex gap-0.5 px-3 pb-2">
            {Object.keys(FILE_KINDS).map((k) => (
              <Chip
                key={k}
                label={k}
                on={kind === k}
                onClick={() => {
                  setKind(k);
                  setActive(0);
                }}
              />
            ))}
          </div>
        )}
        {!form && mode !== "apps" && !idle && (
          <ul aria-label="Results" className="max-h-[420px] overflow-y-auto border-line border-t p-1.5">
            {rows.map((result, i) => (
              <Row
                key={result.key}
                result={result}
                active={i === active}
                trailing={mode === "actions" && result.action ? <QuickKey action={result.action} /> : undefined}
                onHover={() => i !== active && setActive(i)}
                onRun={() => runRow(result)}
              />
            ))}
            {!rows.length && (
              <li className="py-12 text-center text-muted">
                {mode === "clipboard" ? "Text you copy on this desktop shows up here." : "No Results"}
              </li>
            )}
          </ul>
        )}
      </div>
      <AnimatePresence>
        {idle &&
          BROWSE.map((id, i) => {
            const { name, icon: Icon } = MODES[id];
            return (
              <motion.button
                key={id}
                type="button"
                aria-label={name}
                title={`${name}  ⌘${i + 1}`}
                initial={{ opacity: 0, x: -24 * (i + 1), scale: 0.7 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.08 } }}
                transition={{ duration: 0.28, delay: i * 0.02, ease: [0.32, 0.72, 0, 1] }}
                className="glass grid size-14 shrink-0 place-items-center rounded-full [--blur:22px] [--tint:var(--glass-regular)] hover:brightness-110"
                onClick={() => setMode(id)}
              >
                <Icon size={21} strokeWidth={2} />
              </motion.button>
            );
          })}
      </AnimatePresence>
    </motion.div>
  );
}

export function Spotlight() {
  const open = useSystem((s) => s.overlay === "spotlight");
  const close = useSystem((s) => s.closeOverlay);
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-x-0 top-8 bottom-0 z-[2000]" onMouseDown={close} />
      <Panel />
    </>
  );
}

/** Keeps the list of recently used apps that Spotlight suggests. */
useWindows.subscribe((state, before) => {
  if (state.focusedId === before.focusedId) return;
  const appId = state.wins.find((w) => w.id === state.focusedId)?.appId;
  if (!appId || getApp(appId).hidden) return;
  const { recentApps, set } = useSettings.getState();
  if (recentApps[0] !== appId) set({ recentApps: [appId, ...recentApps.filter((id) => id !== appId)].slice(0, 12) });
});

import { useEffect, useRef, useState } from "react";
import type { AppProps } from "../../os/apps";
import { useCommand, useWindows } from "../../os/windows";
import {
  type CalcState,
  clearLabel,
  FUNCTIONS,
  format,
  type Input,
  initial,
  inputForKey,
  type Op,
  pendingExpression,
  press,
} from "./calc";

const SCIENTIFIC_MIN_WIDTH = 520;
const HISTORY_W = 208;
const SIZES = { basic: { w: 250, h: 390 }, scientific: { w: 680, h: 440 } };

interface Key {
  label: string;
  input: Input;
  tone?: "fn" | "op" | "light";
  wide?: boolean;
}

const op = (o: Op): Key => ({ label: o, input: { type: "op", op: o }, tone: "op" });
const digit = (d: string, wide = false): Key => ({ label: d, input: { type: "digit", digit: d }, wide });

const BASIC: Key[] = [
  { label: "AC", input: { type: "clear" }, tone: "light" },
  { label: "±", input: { type: "sign" }, tone: "light" },
  { label: "%", input: { type: "percent" }, tone: "light" },
  op("÷"),
  ...["7", "8", "9"].map((d) => digit(d)),
  op("×"),
  ...["4", "5", "6"].map((d) => digit(d)),
  op("−"),
  ...["1", "2", "3"].map((d) => digit(d)),
  op("+"),
  digit("0", true),
  { label: ".", input: { type: "dot" } },
  { label: "=", input: { type: "equals" }, tone: "op" },
];

const SCIENTIFIC: Key[] = [
  ...(["mc", "m+", "m−", "mr"] as const).map(
    (action): Key => ({ label: action, input: { type: "memory", action }, tone: "fn" }),
  ),
  ...Object.keys(FUNCTIONS).map((name): Key => ({ label: name, input: { type: "fn", name }, tone: "fn" })),
  { label: "xʸ", input: { type: "op", op: "^" }, tone: "fn" },
  { label: "π", input: { type: "value", value: Math.PI }, tone: "fn" },
  { label: "e", input: { type: "value", value: Math.E }, tone: "fn" },
  { label: "Rand", input: { type: "random" }, tone: "fn" },
  { label: "Rad", input: { type: "angle" }, tone: "fn" },
];

interface Entry {
  expression: string;
  result: string;
}

// Calculator is always dark, like the macOS app, regardless of system appearance.
const TONES = {
  fn: "bg-[#2c2c2e] text-[13px]",
  op: "bg-[#ff9f0a] text-[22px]",
  light: "bg-[#5c5c5f]",
  digit: "bg-[#3a3a3c]",
};

export default function Calculator({ win }: AppProps) {
  const [state, setState] = useState<CalcState>(initial);
  const [history, setHistory] = useState<Entry[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const scientific = win.w - (showHistory ? HISTORY_W : 0) >= SCIENTIFIC_MIN_WIDTH;
  const send = (input: Input) => {
    const expression = input.type === "equals" ? pendingExpression(state) : null;
    const next = press(state, input);
    if (expression) setHistory((list) => [{ expression, result: next.display }, ...list].slice(0, 100));
    setState(next);
  };

  useEffect(() => ref.current?.focus(), []);
  /** The history list opens as a column beside the keypad, so the window widens to make room for it. */
  const toggleHistory = () => {
    const w = win.w + (showHistory ? -HISTORY_W : HISTORY_W);
    useWindows.getState().update(win.id, { w, x: Math.max(0, Math.min(win.x, window.innerWidth - w)) });
    setShowHistory(!showHistory);
  };
  useCommand(win.id, (command) => {
    if (command === "basic" || command === "scientific")
      useWindows.getState().update(win.id, { ...SIZES[command], w: SIZES[command].w + (showHistory ? HISTORY_W : 0) });
    if (command === "history") toggleHistory();
    if (command === "clear-history") setHistory([]);
    if (command === "copy") navigator.clipboard?.writeText(state.display).catch(() => undefined);
    if (command === "paste")
      navigator.clipboard
        ?.readText()
        .then((text) => {
          const value = Number.parseFloat(text.replace(/[^\d.eE+-]/g, ""));
          if (Number.isFinite(value)) send({ type: "value", value });
        })
        .catch(() => undefined);
  });

  const renderKey = (key: Key) => {
    const label =
      key.input.type === "clear"
        ? clearLabel(state)
        : key.input.type === "angle"
          ? state.rad
            ? "Deg"
            : "Rad"
          : key.label;
    const input: Input = key.input.type === "clear" && label === "C" ? { type: "clearEntry" } : key.input;
    return (
      <button
        key={key.label}
        type="button"
        aria-label={label}
        className={`rounded-full text-[19px] text-white transition-[filter] active:brightness-150 ${TONES[key.tone ?? "digit"]} ${key.tone === "fn" && state.rad && key.input.type === "angle" ? "bg-[#5c5c5f]!" : ""} ${
          key.wide ? "col-span-2" : ""
        } ${state.op === key.label && state.fresh ? "bg-white! text-orange-400!" : ""}`}
        onClick={() => send(input)}
      >
        {label}
      </button>
    );
  };

  return (
    <div
      ref={ref}
      role="application"
      aria-label="Calculator"
      tabIndex={-1}
      className="relative flex h-full flex-col overflow-hidden bg-[#1c1c1e]/95 px-2.5 pb-2.5 text-white outline-none"
      style={{ paddingRight: showHistory ? HISTORY_W + 10 : undefined }}
      onKeyDown={(e) => {
        const input = inputForKey(e.key);
        if (!input || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        send(input);
      }}
    >
      <div className="titlebar flex flex-col items-end px-2 pt-7 pb-2">
        <span className="h-4 truncate text-[12px] text-white/45 tabular-nums">
          {scientific && (state.rad ? "Rad" : "")}{" "}
          {state.op && state.acc !== null && state.fresh
            ? `${format(state.acc)} ${state.op}`
            : (pendingExpression(state) ?? "")}
        </span>
        <output className="max-w-full truncate font-light text-[46px] leading-none tabular-nums">
          {state.display}
        </output>
      </div>
      <div className="flex min-h-0 flex-1 gap-2">
        {scientific && (
          <div className="grid flex-[1.6] auto-rows-[minmax(0,1fr)] grid-cols-6 gap-1.5 text-[15px]">
            {SCIENTIFIC.map(renderKey)}
          </div>
        )}
        <div className="grid flex-1 auto-rows-[minmax(0,1fr)] grid-cols-4 gap-2">{BASIC.map(renderKey)}</div>
      </div>
      {showHistory && (
        <aside
          aria-label="History"
          className="absolute inset-y-0 right-0 flex w-52 flex-col border-white/10 border-l bg-[#2c2c2e] p-3 pt-9"
        >
          <div className="mb-2 flex items-center">
            <h2 className="flex-1 font-semibold text-[13px]">History</h2>
            <button type="button" className="text-[11px] text-white/60 hover:text-white" onClick={() => setHistory([])}>
              Clear
            </button>
          </div>
          {history.length === 0 && <p className="mt-6 text-center text-[12px] text-white/45">No History</p>}
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {history.map((entry, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: history is append-only
              <li key={i}>
                <button
                  type="button"
                  className="w-full rounded-[6px] px-2 py-1 text-right hover:bg-white/10"
                  onClick={() => send({ type: "value", value: Number(entry.result) })}
                >
                  <span className="block text-[11px] text-white/50">{entry.expression}</span>
                  <span className="block text-[15px] tabular-nums">{entry.result}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}

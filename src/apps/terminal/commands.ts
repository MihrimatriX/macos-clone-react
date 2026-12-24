import { APPS } from "../../os/apps";
import { children, type FsNode, formatSize, isText, pathOf, resolve, sizeOf, useFs } from "../../os/fs";
import { LOCALE } from "../../os/locale";

/** A running window, as `ps` lists it and `kill` ends it. */
export interface Process {
  pid: number;
  name: string;
  title: string;
}

/** What a command can see and do; the Terminal UI provides it, tests provide a fake. */
export interface Shell {
  cwd: string;
  user: string;
  history: string[];
  setCwd: (id: string) => void;
  print: (text: string) => void;
  clear: () => void;
  open: (id: string) => void;
  /** Output of the previous command in a pipeline. */
  stdin?: string;
  /** Output goes to a pipe or file rather than the screen. */
  piped?: boolean;
  /** Launches an app by name (`open -a Safari`). */
  launch?: (appId: string) => void;
  processes?: () => Process[];
  kill?: (pid: number) => boolean;
}

type Command = (args: string[], sh: Shell) => void;

const fs = () => useFs.getState();

function need(sh: Shell, path: string) {
  const id = resolve(fs().nodes, sh.cwd, path);
  if (!id) throw new Error(`${path}: No such file or directory`);
  return id;
}

/** Parent folder and basename for a path that may not exist yet. */
function target(sh: Shell, path: string) {
  const slash = path.lastIndexOf("/");
  const dir = slash < 0 ? "." : path.slice(0, slash) || "/";
  return { parentId: need(sh, dir), name: path.slice(slash + 1) };
}

function parseFlags(args: string[]) {
  const flags = new Set(args.filter((a) => a.startsWith("-")).flatMap((a) => [...a.slice(1)]));
  return { flags, paths: args.filter((a) => !a.startsWith("-")) };
}

/** Shared by mv and cp: into an existing folder, or to a new path/name. */
function transfer(args: string[], sh: Shell, mode: "move" | "copy") {
  const { flags, paths } = parseFlags(args);
  const [src, dest] = paths;
  if (!src || !dest) throw new Error("usage: source target");
  const id = need(sh, src);
  if (mode === "copy" && fs().nodes[id]?.kind === "dir" && !flags.has("r"))
    throw new Error(`${src} is a directory (not copied)`);
  const action = fs()[mode];
  const destId = resolve(fs().nodes, sh.cwd, dest);
  if (destId && fs().nodes[destId]?.kind === "dir") return action(id, destId);
  const { parentId, name } = target(sh, dest);
  action(id, parentId, name);
}

/** Text a filter reads: the named files concatenated, or stdin when there are none. */
function input(paths: string[], sh: Shell) {
  if (!paths.length) return sh.stdin ?? "";
  return paths
    .map((path) => {
      const node = fs().nodes[need(sh, path)];
      if (node?.kind === "dir") throw new Error(`${path}: Is a directory`);
      return node && isText(node) ? node.content : "";
    })
    .join("");
}

const lines = (text: string) => text.replace(/\n$/, "").split("\n");

/** `-n 5`, `-5` or the default, for head and tail. */
function count(args: string[], fallback = 10) {
  const at = args.indexOf("-n");
  if (at >= 0) return { n: Number(args[at + 1]) || fallback, rest: args.filter((_, i) => i !== at && i !== at + 1) };
  const short = args.find((a) => /^-\d+$/.test(a));
  return { n: short ? Number(short.slice(1)) : fallback, rest: args.filter((a) => a !== short) };
}

function tree(id: string, prefix: string, out: string[]) {
  const items = children(fs().nodes, id).filter((n) => !n.name.startsWith("."));
  items.forEach((node, i) => {
    const last = i === items.length - 1;
    out.push(`${prefix}${last ? "└── " : "├── "}${node.name}`);
    if (node.kind === "dir") tree(node.id, `${prefix}${last ? "    " : "│   "}`, out);
  });
}

/** Unix-style mode string and size for `ls -l`. */
function longEntry(node: FsNode) {
  const mode = node.kind === "dir" ? "drwxr-xr-x" : "-rw-r--r--";
  const size = String(node.kind === "dir" ? 64 : sizeOf(fs().nodes, node.id)).padStart(8);
  const date = new Date(node.modifiedAt).toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${mode}  1 guest  staff ${size} ${date.replace(",", "")} ${node.name}${node.kind === "dir" ? "/" : ""}`;
}

const MANUAL: Record<string, string> = {
  ls: "ls [-a] [-l] [path] — list a folder",
  cd: "cd [path] — change the working folder",
  grep: "grep [-i] [-v] [-n] pattern [file…] — print lines matching a pattern",
  find: "find [path] [-name pattern] — search for files by name (* and ? wildcards)",
  open: "open [-a App] [path…] — open files, folders or apps",
  ps: "ps — list running windows",
  kill: "kill pid — close a window",
  say: "say text — speak text aloud",
};

const COMMANDS: Record<string, Command> = {
  help: (_, sh) =>
    sh.print(
      `Commands: ${Object.keys(COMMANDS).sort().join("  ")}\nUse | to pipe, ; and && to chain, > and >> to redirect.`,
    ),
  man: ([name], sh) => {
    if (!name) throw new Error("What manual page do you want?");
    sh.print(MANUAL[name] ?? (COMMANDS[name] ? `${name} — see help` : `No manual entry for ${name}`));
  },
  pwd: (_, sh) => sh.print(pathOf(fs().nodes, sh.cwd)),
  whoami: (_, sh) => sh.print(sh.user),
  date: (_, sh) => sh.print(new Date().toString()),
  echo: (args, sh) => sh.print(args[0] === "-n" ? args.slice(1).join(" ") : args.join(" ")),
  uname: (args, sh) =>
    sh.print(args.includes("-a") ? "Darwin macbook 26.0.0 Darwin Kernel Version 26.0.0 arm64" : "Darwin"),
  sw_vers: (_, sh) => sh.print("ProductName:\t\tmacOS\nProductVersion:\t\t26.0\nBuildVersion:\t\t26A_web"),
  uptime: (_, sh) => {
    const mins = Math.floor(performance.now() / 60000);
    sh.print(
      `${new Date().toLocaleTimeString(LOCALE)}  up ${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}, 1 user`,
    );
  },
  which: (args, sh) => {
    for (const name of args) sh.print(COMMANDS[name] ? `/bin/${name}` : `${name} not found`);
  },
  cal: (_, sh) => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const title = now.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const cells = [...Array(first).fill("  "), ...Array.from({ length: days }, (_, i) => String(i + 1).padStart(2))];
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7).join(" "));
    sh.print([title.padStart(10 + title.length / 2), "Su Mo Tu We Th Fr Sa", ...weeks].join("\n"));
  },
  seq: (args, sh) => {
    const [a, b] = args.map(Number);
    const [from, to] = b === undefined ? [1, a ?? 0] : [a ?? 1, b];
    sh.print(Array.from({ length: Math.max(0, Math.min(10000, to - from + 1)) }, (_, i) => from + i).join("\n"));
  },
  basename: ([path = ""], sh) => sh.print(path.replace(/\/$/, "").split("/").pop() ?? ""),
  dirname: ([path = ""], sh) => sh.print(path.includes("/") ? path.replace(/\/[^/]*\/?$/, "") || "/" : "."),
  grep: (args, sh) => {
    const { flags, paths } = parseFlags(args);
    const [pattern, ...files] = paths;
    if (pattern === undefined) throw new Error("usage: grep [-ivn] pattern [file ...]");
    const re = new RegExp(pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*"), flags.has("i") ? "i" : "");
    const hits = lines(input(files, sh))
      .map((line, i) => ({ line, i }))
      .filter(({ line }) => re.test(line) !== flags.has("v"));
    if (!hits.length) throw new Exit(1);
    sh.print(hits.map(({ line, i }) => (flags.has("n") ? `${i + 1}:${line}` : line)).join("\n"));
  },
  head: (args, sh) => {
    const { n, rest } = count(args);
    sh.print(lines(input(rest, sh)).slice(0, n).join("\n"));
  },
  tail: (args, sh) => {
    const { n, rest } = count(args);
    sh.print(lines(input(rest, sh)).slice(-n).join("\n"));
  },
  wc: (args, sh) => {
    const { flags, paths } = parseFlags(args);
    const text = input(paths, sh);
    const counts = { l: (text.match(/\n/g) ?? []).length, w: text.split(/\s+/).filter(Boolean).length, c: text.length };
    const pick = (["l", "w", "c"] as const).filter((k) => flags.size === 0 || flags.has(k));
    sh.print(pick.map((k) => String(counts[k]).padStart(8)).join("") + (paths[0] ? ` ${paths[0]}` : ""));
  },
  sort: (args, sh) => {
    const { flags, paths } = parseFlags(args);
    const sorted = lines(input(paths, sh)).sort((a, b) =>
      flags.has("n") ? Number(a) - Number(b) : a.localeCompare(b),
    );
    sh.print((flags.has("r") ? sorted.reverse() : sorted).join("\n"));
  },
  uniq: (args, sh) => {
    const { flags, paths } = parseFlags(args);
    const out: [string, number][] = [];
    for (const line of lines(input(paths, sh))) {
      const last = out.at(-1);
      if (last && last[0] === line) last[1]++;
      else out.push([line, 1]);
    }
    sh.print(out.map(([line, n]) => (flags.has("c") ? `${String(n).padStart(4)} ${line}` : line)).join("\n"));
  },
  find: (args, sh) => {
    const at = args.indexOf("-name");
    const pattern = at >= 0 ? args[at + 1] : undefined;
    const start = args.find((a, i) => !a.startsWith("-") && i !== at + 1) ?? ".";
    const root = need(sh, start);
    const re = pattern
      ? new RegExp(
          `^${pattern
            .replace(/[.+^${}()|[\]\\]/g, "\\$&")
            .replace(/\*/g, ".*")
            .replace(/\?/g, ".")}$`,
        )
      : null;
    const out: string[] = [];
    const walk = (id: string, path: string) => {
      for (const node of children(fs().nodes, id)) {
        const full = `${path}/${node.name}`;
        if (!re || re.test(node.name)) out.push(full);
        if (node.kind === "dir") walk(node.id, full);
      }
    };
    if (!re) out.push(start);
    walk(root, start.replace(/\/$/, ""));
    sh.print(out.join("\n"));
  },
  tree: ([path = "."], sh) => {
    const out = [path];
    tree(need(sh, path), "", out);
    sh.print(out.join("\n"));
  },
  du: ([path = "."], sh) => sh.print(`${formatSize(sizeOf(fs().nodes, need(sh, path)))}\t${path}`),
  rmdir: (args, sh) => {
    for (const path of args) {
      const id = need(sh, path);
      if (children(fs().nodes, id).length) throw new Error(`${path}: Directory not empty`);
      fs().remove(id);
    }
  },
  ps: (_, sh) => {
    const list = sh.processes?.() ?? [];
    sh.print(
      ["  PID TTY      CMD", ...list.map((p) => `${String(p.pid).padStart(5)} ttys000  ${p.name} — ${p.title}`)].join(
        "\n",
      ),
    );
  },
  kill: (args, sh) => {
    for (const pid of args.filter((a) => !a.startsWith("-"))) {
      if (!sh.kill?.(Number(pid))) throw new Error(`kill ${pid}: No such process`);
    }
  },
  say: (args, sh) => {
    const text = args.join(" ") || sh.stdin || "";
    if (typeof speechSynthesis !== "undefined") speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  },
  clear: (_, sh) => sh.clear(),
  history: (_, sh) => sh.print(sh.history.map((line, i) => `${String(i + 1).padStart(5)}  ${line}`).join("\n")),
  ls: (args, sh) => {
    const { flags, paths } = parseFlags(args);
    const id = need(sh, paths[0] ?? ".");
    const node = fs().nodes[id];
    if (node?.kind === "file") return sh.print(flags.has("l") ? longEntry(node) : node.name);
    const items = children(fs().nodes, id).filter((n) => flags.has("a") || !n.name.startsWith("."));
    if (flags.has("l")) return sh.print([`total ${items.length}`, ...items.map(longEntry)].join("\n"));
    // Piped output is one name per line, as ls does when stdout is not a terminal.
    sh.print(
      items.map((n) => (n.kind === "dir" ? `${n.name}/` : n.name)).join(flags.has("1") || sh.piped ? "\n" : "  "),
    );
  },
  cd: ([path = "~"], sh) => {
    const id = need(sh, path);
    if (fs().nodes[id]?.kind !== "dir") throw new Error(`not a directory: ${path}`);
    sh.setCwd(id);
  },
  mkdir: (args, sh) => {
    for (const path of args) {
      const { parentId, name } = target(sh, path);
      fs().create(parentId, name, "dir");
    }
  },
  touch: (args, sh) => {
    for (const path of args) {
      const id = resolve(fs().nodes, sh.cwd, path);
      const node = id ? fs().nodes[id] : undefined;
      if (node) fs().write(node.id, node.content);
      else {
        const { parentId, name } = target(sh, path);
        fs().create(parentId, name, "file");
      }
    }
  },
  rm: (args, sh) => {
    const { flags, paths } = parseFlags(args);
    for (const path of paths) {
      const id = need(sh, path);
      if (fs().nodes[id]?.kind === "dir" && !flags.has("r")) throw new Error(`${path}: is a directory`);
      fs().remove(id);
    }
  },
  mv: (args, sh) => transfer(args, sh, "move"),
  cp: (args, sh) => transfer(args, sh, "copy"),
  cat: (args, sh) => {
    if (!args.length) return sh.print((sh.stdin ?? "").replace(/\n$/, ""));
    for (const path of args) {
      const node = fs().nodes[need(sh, path)];
      if (node?.kind === "dir") throw new Error(`${path}: Is a directory`);
      if (node) sh.print(isText(node) ? node.content.replace(/\n$/, "") : `[binary ${node.mime}]`);
    }
  },
  open: (args, sh) => {
    const at = args.indexOf("-a");
    if (at >= 0) {
      const name = (args[at + 1] ?? "").toLowerCase().replace(/\.app$/, "");
      const app = APPS.find((a) => a.name.toLowerCase() === name || a.id === name);
      if (!app) throw new Error(`Unable to find application named '${args[at + 1] ?? ""}'`);
      sh.launch?.(app.id);
      return;
    }
    for (const path of args) sh.open(need(sh, path));
  },
  neofetch: (_, sh) => {
    const logo = ["    ____    ", "   /    \\   ", "  /      \\  ", "  \\      /  ", "   \\____/   "];
    const info = [
      `${sh.user}@macbook`,
      "OS: macOS Web 1.0",
      "Shell: zsh (simulated)",
      `Resolution: ${globalThis.screen?.width ?? 0}x${globalThis.screen?.height ?? 0}`,
      `Files: ${Object.keys(fs().nodes).length}`,
    ];
    sh.print(logo.map((line, i) => `${line}  ${info[i] ?? ""}`).join("\n"));
  },
};

/** A command's exit status other than 0 without an error message (grep with no matches). */
class Exit extends Error {
  constructor(readonly code: number) {
    super("");
  }
}

/** Splits on spaces, honouring quotes; ">" and ">>" become their own tokens even without spaces. */
export function tokenize(line: string) {
  const tokens: string[] = [];
  let current = "";
  let quote: string | null = null;
  let started = false;
  const flush = () => {
    if (current || started) tokens.push(current);
    current = "";
    started = false;
  };
  for (const [i, ch] of [...line].entries()) {
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (ch === " ") flush();
    else if (ch === ">") {
      flush();
      if (line[i - 1] === ">") tokens[tokens.length - 1] = ">>";
      else tokens.push(">");
    } else current += ch;
  }
  flush();
  return tokens;
}

/** Splits a command line on unquoted ";", "&&" and "|" into a list of pipelines joined by ; or &&. */
export function parseLine(line: string) {
  const chain: { pipeline: string[]; join: ";" | "&&" }[] = [];
  let pipeline: string[] = [];
  let current = "";
  let quote: string | null = null;
  let join: ";" | "&&" = ";";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] ?? "";
    if (quote) {
      if (ch === quote) quote = null;
      current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === "|" && line[i + 1] !== "|") {
      pipeline.push(current);
      current = "";
    } else if (ch === ";" || (ch === "&" && line[i + 1] === "&")) {
      pipeline.push(current);
      chain.push({ pipeline, join });
      join = ch === ";" ? ";" : "&&";
      if (ch === "&") i++;
      pipeline = [];
      current = "";
    } else current += ch;
  }
  pipeline.push(current);
  chain.push({ pipeline, join });
  return chain.filter((c) => c.pipeline.some((p) => p.trim()));
}

/** $HOME, $USER, $PWD and ~ at the start of a word. */
function expand(token: string, sh: Shell) {
  const vars: Record<string, string> = {
    HOME: pathOf(fs().nodes, resolve(fs().nodes, sh.cwd, "~") ?? sh.cwd),
    USER: sh.user,
    PWD: pathOf(fs().nodes, sh.cwd),
    SHELL: "/bin/zsh",
  };
  return token.replace(/\$(\w+)|\$\{(\w+)\}/g, (_, a, b) => vars[a ?? b] ?? "");
}

/** Runs one command, with redirection; returns its exit status. */
function runOne(
  segment: string,
  sh: Shell,
  stdin: string | undefined,
  print: (text: string) => void,
  piped: boolean,
): number {
  const tokens = tokenize(segment.trim()).map((t) => expand(t, sh));
  const redirect = tokens.findIndex((t) => t === ">" || t === ">>");
  const [name, ...args] = redirect < 0 ? tokens : tokens.slice(0, redirect);
  if (!name) return 0;
  const command = COMMANDS[name];
  if (!command) {
    print(`zsh: command not found: ${name}`);
    return 127;
  }
  const captured: string[] = [];
  try {
    command(args, {
      ...sh,
      stdin,
      piped: piped || redirect >= 0,
      print: redirect < 0 ? print : (text) => captured.push(text),
    });
    if (redirect >= 0) {
      const file = tokens[redirect + 1];
      if (!file) throw new Error("parse error near `\\n`");
      const text = captured.map((t) => `${t}\n`).join("");
      const existing = resolve(fs().nodes, sh.cwd, file);
      const node = existing ? fs().nodes[existing] : undefined;
      if (node) fs().write(node.id, tokens[redirect] === ">>" ? node.content + text : text);
      else {
        const { parentId, name: fileName } = target(sh, file);
        fs().create(parentId, fileName, "file", text);
      }
    }
    return 0;
  } catch (err) {
    if (err instanceof Exit) return err.code;
    print(`${name}: ${(err as Error).message}`);
    return 1;
  }
}

/** Runs a full command line: pipelines joined by ; and &&, each stage's output feeding the next. */
export function run(line: string, sh: Shell) {
  let status = 0;
  for (const { pipeline, join } of parseLine(line)) {
    if (join === "&&" && status !== 0) continue;
    let stdin: string | undefined;
    pipeline.forEach((segment, i) => {
      const last = i === pipeline.length - 1;
      const out: string[] = [];
      status = runOne(segment, sh, stdin, last ? sh.print : (text) => out.push(text), !last);
      stdin = out.map((t) => `${t}\n`).join("");
    });
  }
  return status;
}

/** Tab completion: command names first, then paths relative to the cwd. */
export function complete(line: string, cwd: string): { line: string; options: string[] } {
  const tokens = line.split(" ");
  const last = tokens.pop() ?? "";
  const base = last.slice(0, last.lastIndexOf("/") + 1);
  const dirId = resolve(fs().nodes, cwd, base || ".");
  const candidates =
    tokens.length === 0
      ? Object.keys(COMMANDS)
      : (dirId ? children(fs().nodes, dirId) : []).map((n) => (n.kind === "dir" ? `${n.name}/` : n.name));
  const partial = last.slice(base.length);
  const matches = candidates.filter((c) => c.startsWith(partial));
  if (matches.length === 0) return { line, options: [] };
  const common = matches.reduce((a, b) => {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return a.slice(0, i);
  });
  const finished = matches.length === 1 && !common.endsWith("/") ? " " : "";
  return { line: [...tokens, base + common + finished].join(" "), options: matches.length > 1 ? matches : [] };
}

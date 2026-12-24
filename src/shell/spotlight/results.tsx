import { Calculator, Globe, Ruler, Settings, StickyNote } from "lucide-react";
import type { ReactNode } from "react";
import { noteTitle, useNotes } from "../../apps/notes/store";
import { ACTIONS, type Action, quickKeyOf } from "../../os/actions";
import { type AppDef, getApp, visibleApps } from "../../os/apps";
import { copyText } from "../../os/clipboard";
import { fullName, useContacts } from "../../os/contacts";
import { displayName, type FsNode, prettyPath, TRASH, useFs } from "../../os/fs";
import { activateApp } from "../../os/hotkeys";
import { findPanes } from "../../os/panes";
import { convert, evaluate, fuzzyScore, looksLikeMath } from "../../os/search";
import { useSettings } from "../../os/settings";
import { openNode, useWindows } from "../../os/windows";
import { AppIcon } from "../../ui/AppIcon";
import { ContactAvatar } from "../../ui/ContactAvatar";
import { NodeGlyph } from "../../ui/FileIcon";

export interface Result {
  key: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
  score: number;
  group: string;
  /** Actions with fields open a form instead of running. */
  action?: Action;
  run: () => void;
}

/** A symbol on a coloured squircle, for results that have no icon of their own. */
export const Badge = ({ color, children }: { color: string; children: ReactNode }) => (
  <span
    className="grid size-full place-items-center rounded-[24%] text-white [&_svg]:size-[58%]"
    style={{ background: color }}
  >
    {children}
  </span>
);

export function ActionIcon({ action }: { action: Action }) {
  const app = getApp(action.appId);
  return (
    <span className="relative block size-full">
      <Badge color="#3a3a3f">
        <action.icon />
      </Badge>
      <span className="absolute -right-1 -bottom-1 size-[52%]">
        <AppIcon app={app} />
      </span>
    </span>
  );
}

/** Files Spotlight can find: everything outside the Trash except app bundles, which are listed as apps. */
export const isSearchable = (n: FsNode) =>
  n.parentId !== null && n.parentId !== TRASH && n.mime !== "application/x-app";

const GROUPS = [
  "Calculator",
  "Applications",
  "Actions",
  "Contacts",
  "System Settings",
  "Folders",
  "Documents",
  "Notes",
  "Web",
];
const PER_GROUP = 5;

/** Best match first, the rest grouped by kind. */
function arrange(results: Result[]) {
  const [top, ...rest] = [...results].sort((a, b) => b.score - a.score);
  if (!top) return [];
  return [top, ...GROUPS.flatMap((g) => rest.filter((r) => r.group === g).slice(0, PER_GROUP))];
}

const appResult = (app: AppDef, score: number): Result => ({
  key: `app-${app.id}`,
  title: app.name,
  subtitle: "Application",
  icon: <AppIcon app={app} />,
  score,
  group: "Applications",
  run: () => activateApp(app.id),
});

export const actionResult = (action: Action, score: number): Result => ({
  key: `action-${action.id}`,
  title: action.name,
  subtitle: getApp(action.appId).name,
  icon: <ActionIcon action={action} />,
  score,
  group: "Actions",
  action,
  run: () => {
    action.run({});
  },
});

/** Actions matching a query; an exact quick key beats everything. */
export function matchActions(query: string, keys: Record<string, string>) {
  const q = query.trim().toLowerCase();
  return ACTIONS.flatMap((action) => {
    if (q && quickKeyOf(action, keys) === q) return [{ action, score: 1000 }];
    const score = q ? fuzzyScore(q, action.name) : 0;
    // Scattered letters match almost any long action name; ask for at least one word start.
    return score !== null && score >= (q ? 6 : 0) ? [{ action, score }] : [];
  }).sort((a, b) => b.score - a.score);
}

export function useResults(query: string): Result[] {
  const nodes = useFs((s) => s.nodes);
  const notes = useNotes((s) => s.notes);
  const contacts = useContacts((s) => s.contacts);
  const keys = useSettings((s) => s.quickKeys);
  const q = query.trim();
  if (!q) return [];

  const results: Result[] = [];
  const answer = (title: string, subtitle: string, icon: ReactNode) =>
    results.push({
      key: "answer",
      title,
      subtitle,
      icon,
      score: Number.POSITIVE_INFINITY,
      group: "Calculator",
      run: () => copyText(title),
    });
  const converted = convert(q);
  if (converted)
    answer(
      converted.to,
      `${converted.from} · Return to copy`,
      <Badge color="#5e5ce6">
        <Ruler />
      </Badge>,
    );
  else if (looksLikeMath(q))
    answer(
      String(evaluate(q)),
      `${q} · Return to copy`,
      <Badge color="#ff9f0a">
        <Calculator />
      </Badge>,
    );

  for (const app of visibleApps()) {
    const score = fuzzyScore(q, app.name);
    if (score !== null && score > 3) results.push(appResult(app, score + 10));
  }
  for (const { action, score } of matchActions(q, keys)) results.push(actionResult(action, score));
  for (const c of contacts) {
    const score = fuzzyScore(q, fullName(c));
    if (score !== null && score > 6)
      results.push({
        key: c.id,
        title: fullName(c),
        subtitle: c.company || c.phone,
        icon: <ContactAvatar contact={c} size={32} />,
        score,
        group: "Contacts",
        run: () => useWindows.getState().open("contacts", { contactId: c.id }),
      });
  }
  if (q.length > 2)
    for (const pane of findPanes(q))
      results.push({
        key: `pane-${pane}`,
        title: pane,
        subtitle: "System Settings",
        icon: (
          <Badge color="#8e8e93">
            <Settings />
          </Badge>
        ),
        score: (fuzzyScore(q, pane) ?? 2) - 2,
        group: "System Settings",
        run: () => useWindows.getState().open("settings", { pane }),
      });
  for (const node of Object.values(nodes).filter(isSearchable)) {
    const score = fuzzyScore(q, node.name);
    if (score !== null && score > 3)
      results.push({
        key: node.id,
        title: displayName(node),
        subtitle: prettyPath(nodes, node.parentId ?? node.id),
        icon: <NodeGlyph node={node} />,
        score,
        group: node.kind === "dir" ? "Folders" : "Documents",
        run: () => openNode(node.id),
      });
  }
  const needle = q.toLowerCase();
  for (const note of notes) {
    const byTitle = fuzzyScore(q, noteTitle(note));
    const score = byTitle !== null && byTitle > 3 ? byTitle : note.body.toLowerCase().includes(needle) ? 0 : null;
    if (score !== null)
      results.push({
        key: note.id,
        title: noteTitle(note),
        subtitle: "Notes",
        icon: (
          <Badge color="#ffb800">
            <StickyNote />
          </Badge>
        ),
        score,
        group: "Notes",
        run: () => useWindows.getState().open("notes"),
      });
  }
  results.push({
    key: "web",
    title: `Search the web for “${q}”`,
    subtitle: "Safari",
    icon: (
      <Badge color="#0a84ff">
        <Globe />
      </Badge>
    ),
    score: -50,
    group: "Web",
    run: () => useWindows.getState().open("safari", { url: q }),
  });
  return arrange(results);
}

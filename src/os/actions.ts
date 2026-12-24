import {
  AppWindow,
  Bell,
  BellOff,
  Calculator,
  CalendarPlus,
  FilePlus2,
  FolderPlus,
  Globe,
  Images,
  LayoutGrid,
  ListPlus,
  Lock,
  type LucideIcon,
  Mail,
  MessageCircle,
  Moon,
  MoonStar,
  NotebookPen,
  Phone,
  Play,
  SkipForward,
  SquarePen,
  Timer,
  Trash2,
  Volume2,
} from "lucide-react";
import { isoDate, useCalendar } from "../apps/calendar/store";
import { useJournal } from "../apps/journal/store";
import { sendMail } from "../apps/mail/store";
import { conversationWith, sendMessage } from "../apps/messages/store";
import { useNotes } from "../apps/notes/store";
import { startCall } from "../apps/phone/store";
import { useReminders } from "../apps/reminders/store";
import { type Contact, fullName, useContacts } from "./contacts";
import { confirmEmptyTrash } from "./fileops";
import { DESKTOP, uniqueName, useFs } from "./fs";
import { useMusic } from "./music";
import { notify } from "./notify";
import { fuzzyScore } from "./search";
import { useSettings } from "./settings";
import { useSystem } from "./system";
import { parseMinutes, startCountdown } from "./timer";
import { WALLPAPERS } from "./wallpapers";
import { parseWhen } from "./when";
import { useWindows, type WinProps } from "./windows";

/*
 * Spotlight actions: things to do straight from the search field, without opening the app. An action with
 * fields asks for them inline; a quick key ("sm") jumps straight to it.
 */

export interface ActionField {
  key: string;
  placeholder: string;
  optional?: boolean;
  /** Completions offered while typing. */
  suggest?: () => string[];
}

export interface Action {
  id: string;
  name: string;
  /** The app it belongs to, shown beside the name. */
  appId: string;
  icon: LucideIcon;
  quickKey: string;
  fields?: ActionField[];
  /** Returns a message when the values cannot be used; the form then stays open. */
  run: (values: Record<string, string>) => string | undefined;
}

const people = (pick: (c: Contact) => string) => () =>
  useContacts
    .getState()
    .contacts.filter((c) => pick(c))
    .map(fullName);

/** The contact a typed name means, best match first. */
export function findContact(name: string, needs: (c: Contact) => string): Contact | undefined {
  return useContacts
    .getState()
    .contacts.filter((c) => needs(c))
    .map((c) => ({ c, score: fuzzyScore(name.trim(), fullName(c)) }))
    .filter((m): m is { c: Contact; score: number } => m.score !== null)
    .sort((a, b) => b.score - a.score)[0]?.c;
}

const pad = (n: number) => String(n).padStart(2, "0");
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const open = (appId: string, props: WinProps = {}) => useWindows.getState().open(appId, props);
const BAD_DATE = "Try “tomorrow 5pm”, “friday 09:30” or “in 20 minutes”.";

export const ACTIONS: Action[] = [
  {
    id: "send-message",
    name: "Send Message",
    appId: "messages",
    icon: MessageCircle,
    quickKey: "sm",
    fields: [
      { key: "to", placeholder: "Recipient", suggest: people((c) => c.phone) },
      { key: "text", placeholder: "Message" },
    ],
    run: ({ to = "", text = "" }) => {
      const contact = findContact(to, (c) => c.phone);
      if (!contact) return `No contact named “${to}”.`;
      sendMessage(conversationWith(contact.id), text);
      notify("messages", "Message sent", `To ${fullName(contact)}: ${text}`);
    },
  },
  {
    id: "send-email",
    name: "Send Email",
    appId: "mail",
    icon: Mail,
    quickKey: "se",
    fields: [
      { key: "to", placeholder: "Recipient", suggest: people((c) => c.email) },
      { key: "subject", placeholder: "Subject" },
      { key: "body", placeholder: "Message", optional: true },
    ],
    run: ({ to = "", subject = "", body = "" }) => {
      const email = to.includes("@") ? to.trim() : findContact(to, (c) => c.email)?.email;
      if (!email) return `No contact named “${to}”.`;
      sendMail({ to: email, subject, body });
      notify("mail", "Email sent", `To ${email}: ${subject}`);
    },
  },
  {
    id: "call",
    name: "Start Call",
    appId: "phone",
    icon: Phone,
    quickKey: "ca",
    fields: [{ key: "to", placeholder: "Name or number", suggest: people((c) => c.phone) }],
    run: ({ to = "" }) => {
      const contact = /^[+\d\s()-]+$/.test(to) ? undefined : findContact(to, (c) => c.phone);
      if (!contact && !/\d{3}/.test(to)) return `No contact named “${to}”.`;
      startCall(contact?.phone ?? to.trim(), contact?.id);
    },
  },
  {
    id: "new-note",
    name: "Create Note",
    appId: "notes",
    icon: SquarePen,
    quickKey: "cn",
    fields: [{ key: "text", placeholder: "Text" }],
    run: ({ text = "" }) => {
      const notes = useNotes.getState();
      notes.edit(notes.add("Notes"), text);
      notify("notes", "Note created", text);
    },
  },
  {
    id: "new-reminder",
    name: "Add Reminder",
    appId: "reminders",
    icon: ListPlus,
    quickKey: "ar",
    fields: [
      { key: "title", placeholder: "Reminder" },
      { key: "due", placeholder: "When (optional)", optional: true, suggest: () => ["today", "tonight", "tomorrow"] },
    ],
    run: ({ title = "", due = "" }) => {
      const when = parseWhen(due);
      if (due.trim() && !when) return BAD_DATE;
      const day = when ? isoDate(when.date) : "";
      const item = {
        id: crypto.randomUUID(),
        title,
        notes: "",
        listId: useReminders.getState().lists[0]?.id ?? "reminders",
        done: false,
        flagged: false,
        due: when?.timed ? `${day}T${localTime(when.date)}` : day,
        priority: 0 as const,
        createdAt: Date.now(),
      };
      useReminders.setState((s) => ({ items: [...s.items, item] }));
      notify("reminders", "Reminder added", title);
    },
  },
  {
    id: "new-event",
    name: "Create Event",
    appId: "calendar",
    icon: CalendarPlus,
    quickKey: "ce",
    fields: [
      { key: "title", placeholder: "Event" },
      { key: "when", placeholder: "When", suggest: () => ["tomorrow 09:00", "tomorrow 14:00"] },
    ],
    run: ({ title = "", when = "" }) => {
      const start = parseWhen(when);
      if (!start) return BAD_DATE;
      useCalendar.getState().save({
        id: crypto.randomUUID(),
        title,
        date: isoDate(start.date),
        time: start.timed ? localTime(start.date) : "09:00",
        remind: 10,
        notified: false,
        allDay: !start.timed,
      });
      notify("calendar", "Event created", title);
    },
  },
  {
    id: "journal",
    name: "New Journal Entry",
    appId: "journal",
    icon: NotebookPen,
    quickKey: "je",
    fields: [{ key: "title", placeholder: "Title" }],
    run: ({ title = "" }) => {
      useJournal.getState().add({ title });
      open("journal");
    },
  },
  {
    id: "timer",
    name: "Start Timer",
    appId: "clock",
    icon: Timer,
    quickKey: "st",
    fields: [{ key: "length", placeholder: "Minutes", suggest: () => ["5", "10", "25", "1h"] }],
    run: ({ length = "" }) => {
      const minutes = parseMinutes(length);
      if (!minutes) return "Try “10”, “1:30” or “1h 15m”.";
      startCountdown(minutes);
    },
  },
  {
    id: "new-folder",
    name: "New Folder on Desktop",
    appId: "finder",
    icon: FolderPlus,
    quickKey: "nf",
    fields: [{ key: "name", placeholder: "Name" }],
    run: ({ name = "" }) => {
      if (name.includes("/")) return "A name can’t contain “/”.";
      const fs = useFs.getState();
      fs.create(DESKTOP, uniqueName(fs.nodes, DESKTOP, name.trim()), "dir");
    },
  },
  {
    id: "new-document",
    name: "New Document",
    appId: "textedit",
    icon: FilePlus2,
    quickKey: "nd",
    run: () => {
      open("textedit");
    },
  },
  {
    id: "open-website",
    name: "Open Website",
    appId: "safari",
    icon: Globe,
    quickKey: "ow",
    fields: [{ key: "url", placeholder: "Address or search" }],
    run: ({ url = "" }) => {
      open("safari", { url });
    },
  },
  {
    id: "dark-mode",
    name: "Toggle Dark Mode",
    appId: "settings",
    icon: Moon,
    quickKey: "dm",
    run: () => {
      const dark = document.documentElement.classList.contains("dark");
      useSettings.getState().set({ appearance: dark ? "light" : "dark" });
    },
  },
  {
    id: "focus",
    name: "Toggle Do Not Disturb",
    appId: "settings",
    icon: BellOff,
    quickKey: "dd",
    run: () => {
      useSettings.getState().set({ focus: !useSettings.getState().focus });
    },
  },
  {
    id: "wallpaper",
    name: "Next Wallpaper",
    appId: "settings",
    icon: Images,
    quickKey: "nw",
    run: () => {
      const { wallpaper, set } = useSettings.getState();
      set({ wallpaper: (wallpaper + 1) % WALLPAPERS.length });
    },
  },
  {
    id: "play-pause",
    name: "Play or Pause Music",
    appId: "music",
    icon: Play,
    quickKey: "pp",
    run: () => {
      useMusic.getState().toggle();
    },
  },
  {
    id: "next-song",
    name: "Next Song",
    appId: "music",
    icon: SkipForward,
    quickKey: "ns",
    run: () => {
      useMusic.getState().skip(1);
    },
  },
  {
    id: "volume",
    name: "Set Volume",
    appId: "music",
    icon: Volume2,
    quickKey: "sv",
    fields: [{ key: "percent", placeholder: "0 to 100", suggest: () => ["0", "25", "50", "100"] }],
    run: ({ percent = "" }) => {
      const value = Number(percent.replace("%", ""));
      if (!Number.isFinite(value) || value < 0 || value > 100) return "Enter a number from 0 to 100.";
      useMusic.getState().setVolume(value / 100);
    },
  },
  {
    id: "calculator",
    name: "Open Calculator",
    appId: "calculator",
    icon: Calculator,
    quickKey: "oc",
    run: () => {
      open("calculator");
    },
  },
  {
    id: "mission-control",
    name: "Show Mission Control",
    appId: "finder",
    icon: LayoutGrid,
    quickKey: "mc",
    run: () => {
      useSystem.getState().toggle("mission");
    },
  },
  {
    id: "show-desktop",
    name: "Show Desktop",
    appId: "finder",
    icon: AppWindow,
    quickKey: "sd",
    run: () => {
      useSystem.getState().setShowDesktop(true);
    },
  },
  {
    id: "notifications",
    name: "Show Notification Center",
    appId: "finder",
    icon: Bell,
    quickKey: "nc",
    run: () => {
      useSystem.getState().toggle("notifications");
    },
  },
  {
    id: "empty-trash",
    name: "Empty Trash",
    appId: "finder",
    icon: Trash2,
    quickKey: "et",
    // Asks before anything is erased.
    run: () => {
      confirmEmptyTrash(null);
    },
  },
  {
    id: "lock",
    name: "Lock Screen",
    appId: "settings",
    icon: Lock,
    quickKey: "ls",
    run: () => {
      useSystem.getState().setPhase("login");
    },
  },
  {
    id: "sleep",
    name: "Sleep",
    appId: "settings",
    icon: MoonStar,
    quickKey: "sl",
    run: () => {
      useSystem.getState().setPhase("sleep");
    },
  },
];

/** The action's quick key: the user's own if they set one. */
export const quickKeyOf = (action: Action, custom: Record<string, string>) => custom[action.id] ?? action.quickKey;

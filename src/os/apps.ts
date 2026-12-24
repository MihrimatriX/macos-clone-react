import { type ComponentType, type LazyExoticComponent, lazy } from "react";
import {
  AboutIcon,
  CalculatorIcon,
  CalendarIcon,
  FinderIcon,
  InfoIcon,
  MusicIcon,
  NotesIcon,
  PreviewIcon,
  SafariIcon,
  SettingsIcon,
  TerminalIcon,
  TextEditIcon,
} from "../ui/AppIcons";
import {
  ActivityMonitorIcon,
  AppStoreIcon,
  ClockIcon,
  ContactsIcon,
  GamesIcon,
  JournalIcon,
  MailIcon,
  MapsIcon,
  MessagesIcon,
  PhoneIcon,
  PhotosIcon,
  RemindersIcon,
  StickiesIcon,
  WeatherIcon,
} from "../ui/MoreIcons";
import { useSettings } from "./settings";
import type { Win } from "./windows";

export interface MenuCommand {
  label: string;
  /** Window-manager command (see runCommand) or an app command delivered via useCommand. */
  command: string;
  /** Display form like "⇧⌘N"; hotkeys.ts parses the same string, so menus and shortcuts never drift apart. */
  shortcut?: string;
  /** Makes this a submenu; `command` is then unused. */
  items?: MenuEntry[];
}
export type MenuEntry = MenuCommand | "sep";
export interface MenuDef {
  title: string;
  items: MenuEntry[];
}

export interface Size {
  w: number;
  h: number;
}

export interface AppProps {
  win: Win;
}

export interface AppDef {
  id: string;
  name: string;
  icon: ComponentType;
  component: LazyExoticComponent<ComponentType<AppProps>>;
  defaultSize: Size;
  minSize: Size;
  singleInstance: boolean;
  menus: MenuDef[];
  /** Mime types (or "type/" prefixes) this app opens. */
  fileTypes: string[];
  /** Utility windows that are not listed in the Dock, Apps or Applications. */
  hidden?: boolean;
  /** The app draws its own 52px toolbar (class "titlebar toolbar") under the traffic lights instead of a title bar. */
  unified?: boolean;
  /** Not part of the system: it shows up only after it is installed from the App Store. */
  optional?: boolean;
  /** App Store listing. */
  store?: { category: string; tagline: string; description: string; size: string };
}

export const APPS: AppDef[] = [
  {
    id: "finder",
    name: "Finder",
    unified: true,
    icon: FinderIcon,
    component: lazy(() => import("../apps/finder/Finder")),
    defaultSize: { w: 880, h: 520 },
    minSize: { w: 520, h: 300 },
    singleInstance: false,
    menus: [
      {
        title: "File",
        items: [
          { label: "New Finder Window", command: "new-window", shortcut: "⌘N" },
          { label: "New Folder", command: "new-folder", shortcut: "⇧⌘N" },
          { label: "Open", command: "open", shortcut: "⌘O" },
          "sep",
          { label: "Get Info", command: "get-info", shortcut: "⌘I" },
          { label: "Quick Look", command: "quick-look", shortcut: "⌘Y" },
          { label: "Rename", command: "rename" },
          { label: "Duplicate", command: "duplicate", shortcut: "⌘D" },
          "sep",
          { label: "Move to Trash", command: "trash", shortcut: "⌘⌫" },
          { label: "Empty Trash", command: "empty-trash", shortcut: "⇧⌘⌫" },
        ],
      },
      {
        title: "Edit",
        items: [
          { label: "Undo", command: "undo", shortcut: "⌘Z" },
          { label: "Redo", command: "redo", shortcut: "⇧⌘Z" },
          "sep",
          { label: "Copy", command: "copy", shortcut: "⌘C" },
          { label: "Paste Item", command: "paste", shortcut: "⌘V" },
          { label: "Move Item Here", command: "move-here", shortcut: "⌥⌘V" },
          { label: "Select All", command: "select-all", shortcut: "⌘A" },
        ],
      },
      {
        title: "View",
        items: [
          { label: "as Icons", command: "view-icons", shortcut: "⌘1" },
          { label: "as List", command: "view-list", shortcut: "⌘2" },
          { label: "as Columns", command: "view-columns", shortcut: "⌘3" },
          { label: "as Gallery", command: "view-gallery", shortcut: "⌘4" },
          "sep",
          { label: "Sort by Name", command: "sort-name" },
          { label: "Sort by Kind", command: "sort-kind" },
          { label: "Sort by Date Modified", command: "sort-date" },
          { label: "Sort by Size", command: "sort-size" },
        ],
      },
      {
        title: "Go",
        items: [
          { label: "Back", command: "back", shortcut: "⌘[" },
          { label: "Forward", command: "forward", shortcut: "⌘]" },
          { label: "Enclosing Folder", command: "up", shortcut: "⌘↑" },
          "sep",
          { label: "Recents", command: "go:Recents", shortcut: "⇧⌘F" },
          { label: "Applications", command: "go:Applications", shortcut: "⇧⌘A" },
          { label: "Desktop", command: "go:Desktop", shortcut: "⇧⌘D" },
          { label: "Documents", command: "go:Documents", shortcut: "⇧⌘O" },
          { label: "Downloads", command: "go:Downloads", shortcut: "⇧⌘L" },
          { label: "Home", command: "go:Home", shortcut: "⇧⌘H" },
          { label: "Trash", command: "go:Trash" },
        ],
      },
    ],
    fileTypes: ["inode/directory"],
  },
  {
    id: "terminal",
    name: "Terminal",
    icon: TerminalIcon,
    component: lazy(() => import("../apps/terminal/Terminal")),
    defaultSize: { w: 640, h: 400 },
    minSize: { w: 360, h: 200 },
    singleInstance: false,
    menus: [
      {
        title: "Shell",
        items: [
          { label: "New Window", command: "new-window", shortcut: "⌘N" },
          { label: "New Tab", command: "new-tab", shortcut: "⌘T" },
          "sep",
          { label: "Close Tab", command: "close-tab" },
          "sep",
          { label: "Clear", command: "clear", shortcut: "⌘K" },
        ],
      },
      {
        title: "View",
        items: [
          { label: "Bigger", command: "font-bigger", shortcut: "⌘=" },
          { label: "Smaller", command: "font-smaller", shortcut: "⌘-" },
          { label: "Default Font Size", command: "font-reset", shortcut: "⌘0" },
          "sep",
          {
            label: "Profile",
            command: "",
            items: [
              { label: "Basic", command: "profile:basic" },
              { label: "Pro", command: "profile:pro" },
              { label: "Homebrew", command: "profile:homebrew" },
              { label: "Ocean", command: "profile:ocean" },
            ],
          },
          "sep",
          { label: "Show Previous Tab", command: "tab-prev", shortcut: "⇧⌘[" },
          { label: "Show Next Tab", command: "tab-next", shortcut: "⇧⌘]" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "textedit",
    name: "TextEdit",
    icon: TextEditIcon,
    component: lazy(() => import("../apps/TextEdit")),
    defaultSize: { w: 600, h: 460 },
    minSize: { w: 320, h: 220 },
    singleInstance: false,
    menus: [
      {
        title: "File",
        items: [
          { label: "New", command: "new-window", shortcut: "⌘N" },
          { label: "Open…", command: "open", shortcut: "⌘O" },
          "sep",
          { label: "Save", command: "save", shortcut: "⌘S" },
          { label: "Save As…", command: "save-as", shortcut: "⇧⌘S" },
        ],
      },
      {
        title: "Format",
        items: [
          {
            label: "Font",
            command: "font",
            items: [
              { label: "Bold", command: "format-bold", shortcut: "⌘B" },
              { label: "Italic", command: "format-italic", shortcut: "⌘I" },
              { label: "Underline", command: "format-underline", shortcut: "⌘U" },
              "sep",
              { label: "Bigger", command: "format-bigger", shortcut: "⌘=" },
              { label: "Smaller", command: "format-smaller", shortcut: "⌘-" },
            ],
          },
          {
            label: "Text",
            command: "text",
            items: [
              { label: "Align Left", command: "align-Left", shortcut: "⇧⌘[" },
              { label: "Center", command: "align-Center" },
              { label: "Justify", command: "align-Full" },
              { label: "Align Right", command: "align-Right", shortcut: "⇧⌘]" },
            ],
          },
          "sep",
          { label: "Make Plain Text / Rich Text", command: "toggle-rich", shortcut: "⇧⌘T" },
        ],
      },
    ],
    fileTypes: ["text/", "application/json"],
  },
  {
    id: "safari",
    name: "Safari",
    unified: true,
    icon: SafariIcon,
    component: lazy(() => import("../apps/safari/Safari")),
    defaultSize: { w: 960, h: 620 },
    minSize: { w: 480, h: 320 },
    singleInstance: false,
    menus: [
      {
        title: "File",
        items: [
          { label: "New Window", command: "new-window", shortcut: "⌘N" },
          { label: "New Private Window", command: "new-private", shortcut: "⇧⌘N" },
          { label: "New Tab", command: "new-tab", shortcut: "⌘T" },
          "sep",
          { label: "Close Tab", command: "close-tab" },
        ],
      },
      {
        title: "View",
        items: [
          { label: "Show Sidebar", command: "sidebar", shortcut: "⇧⌘L" },
          { label: "Show Reading List", command: "reading-sidebar", shortcut: "⌃⌘2" },
          "sep",
          { label: "Reload Page", command: "reload", shortcut: "⌘R" },
          "sep",
          { label: "Show Previous Tab", command: "previous-tab", shortcut: "⇧⌘[" },
          { label: "Show Next Tab", command: "next-tab", shortcut: "⇧⌘]" },
        ],
      },
      {
        title: "History",
        items: [
          { label: "Show Start Page", command: "home", shortcut: "⇧⌘H" },
          { label: "Back", command: "back", shortcut: "⌘[" },
          { label: "Forward", command: "forward", shortcut: "⌘]" },
          "sep",
          { label: "Reopen Last Closed Tab", command: "reopen-tab", shortcut: "⇧⌘T" },
          "sep",
          { label: "Show All History", command: "history", shortcut: "⌘Y" },
          { label: "Clear History…", command: "clear-history" },
        ],
      },
      {
        title: "Bookmarks",
        items: [
          { label: "Add Bookmark", command: "bookmark", shortcut: "⌘D" },
          { label: "Add to Reading List", command: "reading-list", shortcut: "⇧⌘D" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "notes",
    name: "Notes",
    unified: true,
    icon: NotesIcon,
    component: lazy(() => import("../apps/notes/Notes")),
    defaultSize: { w: 860, h: 520 },
    minSize: { w: 640, h: 320 },
    singleInstance: true,
    menus: [
      {
        title: "File",
        items: [
          { label: "New Note", command: "new-note", shortcut: "⌘N" },
          { label: "New Folder", command: "new-folder", shortcut: "⇧⌘N" },
          "sep",
          { label: "Pin Note", command: "pin" },
          { label: "Delete Note", command: "delete" },
        ],
      },
      {
        title: "Format",
        items: [
          { label: "Heading", command: "format:heading", shortcut: "⇧⌘H" },
          { label: "Subheading", command: "format:subheading", shortcut: "⇧⌘J" },
          { label: "Body", command: "format:body", shortcut: "⇧⌘B" },
          "sep",
          { label: "Bulleted List", command: "format:bullet", shortcut: "⇧⌘7" },
          { label: "Numbered List", command: "format:number", shortcut: "⇧⌘9" },
          { label: "Checklist", command: "format:check", shortcut: "⇧⌘L" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "preview",
    name: "Preview",
    unified: true,
    icon: PreviewIcon,
    component: lazy(() => import("../apps/Preview")),
    defaultSize: { w: 720, h: 560 },
    minSize: { w: 360, h: 300 },
    singleInstance: false,
    menus: [
      {
        title: "File",
        items: [
          { label: "Open…", command: "open", shortcut: "⌘O" },
          "sep",
          { label: "Save", command: "save", shortcut: "⌘S" },
        ],
      },
      {
        title: "View",
        items: [
          { label: "Show Markup Toolbar", command: "markup", shortcut: "⇧⌘A" },
          "sep",
          { label: "Zoom In", command: "zoom-in", shortcut: "⌘=" },
          { label: "Zoom Out", command: "zoom-out", shortcut: "⌘-" },
          { label: "Actual Size", command: "actual-size", shortcut: "⌘0" },
          "sep",
          { label: "Rotate Left", command: "rotate-left", shortcut: "⌘L" },
          { label: "Rotate Right", command: "rotate-right", shortcut: "⌘R" },
          "sep",
          { label: "Slideshow", command: "slideshow", shortcut: "⇧⌘F" },
        ],
      },
      {
        title: "Go",
        items: [
          { label: "Previous", command: "previous", shortcut: "⌘←" },
          { label: "Next", command: "next", shortcut: "⌘→" },
        ],
      },
    ],
    fileTypes: ["image/"],
  },
  {
    id: "music",
    name: "Music",
    unified: true,
    icon: MusicIcon,
    component: lazy(() => import("../apps/Music")),
    defaultSize: { w: 900, h: 540 },
    minSize: { w: 480, h: 300 },
    singleInstance: true,
    menus: [
      {
        title: "File",
        items: [
          { label: "New Playlist", command: "new-playlist", shortcut: "⌘N" },
          "sep",
          { label: "Import…", command: "import", shortcut: "⇧⌘O" },
        ],
      },
      {
        title: "Controls",
        items: [
          { label: "Play / Pause", command: "toggle", shortcut: "Space" },
          { label: "Next", command: "next", shortcut: "⌘→" },
          { label: "Previous", command: "previous", shortcut: "⌘←" },
          "sep",
          { label: "Increase Volume", command: "louder", shortcut: "⌘↑" },
          { label: "Decrease Volume", command: "quieter", shortcut: "⌘↓" },
          "sep",
          { label: "Shuffle", command: "shuffle" },
          { label: "Repeat", command: "repeat", shortcut: "⌘L" },
          "sep",
          { label: "Playing Next", command: "up-next", shortcut: "⌥⌘U" },
        ],
      },
    ],
    fileTypes: ["audio/"],
  },
  {
    id: "calendar",
    name: "Calendar",
    unified: true,
    icon: CalendarIcon,
    component: lazy(() => import("../apps/calendar/Calendar")),
    defaultSize: { w: 860, h: 600 },
    minSize: { w: 560, h: 420 },
    singleInstance: true,
    menus: [
      { title: "File", items: [{ label: "New Event", command: "new-event", shortcut: "⌘N" }] },
      {
        title: "View",
        items: [
          { label: "Day", command: "view-day", shortcut: "⌘1" },
          { label: "Week", command: "view-week", shortcut: "⌘2" },
          { label: "Month", command: "view-month", shortcut: "⌘3" },
          { label: "Year", command: "view-year", shortcut: "⌘4" },
          "sep",
          { label: "Show Calendar List", command: "sidebar" },
          "sep",
          { label: "Previous", command: "previous", shortcut: "⌘←" },
          { label: "Next", command: "next", shortcut: "⌘→" },
          { label: "Go to Today", command: "today", shortcut: "⌘T" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "calculator",
    name: "Calculator",
    unified: true,
    icon: CalculatorIcon,
    component: lazy(() => import("../apps/calculator/Calculator")),
    defaultSize: { w: 250, h: 390 },
    minSize: { w: 230, h: 360 },
    singleInstance: true,
    menus: [
      {
        title: "View",
        items: [
          { label: "Basic", command: "basic", shortcut: "⌘1" },
          { label: "Scientific", command: "scientific", shortcut: "⌘2" },
          "sep",
          { label: "Show History", command: "history", shortcut: "⌃⌘S" },
          { label: "Clear History", command: "clear-history" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "mail",
    name: "Mail",
    unified: true,
    icon: MailIcon,
    component: lazy(() => import("../apps/mail/Mail")),
    defaultSize: { w: 980, h: 600 },
    minSize: { w: 640, h: 360 },
    singleInstance: true,
    menus: [
      {
        title: "File",
        items: [{ label: "New Message", command: "compose", shortcut: "⌘N" }],
      },
      {
        title: "Mailbox",
        items: [
          { label: "Get All New Mail", command: "fetch", shortcut: "⇧⌘N" },
          "sep",
          { label: "Erase Deleted Items", command: "empty-trash" },
        ],
      },
      {
        title: "Message",
        items: [
          { label: "Reply", command: "reply", shortcut: "⌘R" },
          { label: "Reply All", command: "reply-all", shortcut: "⇧⌘R" },
          { label: "Forward", command: "forward", shortcut: "⇧⌘F" },
          "sep",
          { label: "Mark as Unread", command: "toggle-read", shortcut: "⇧⌘U" },
          { label: "Flag", command: "flag", shortcut: "⇧⌘L" },
          { label: "Delete", command: "delete", shortcut: "⌘⌫" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "messages",
    name: "Messages",
    unified: true,
    icon: MessagesIcon,
    component: lazy(() => import("../apps/messages/Messages")),
    defaultSize: { w: 820, h: 560 },
    minSize: { w: 560, h: 360 },
    singleInstance: true,
    menus: [
      { title: "File", items: [{ label: "New Message", command: "new", shortcut: "⌘N" }] },
      {
        title: "Conversation",
        items: [
          { label: "Pin", command: "pin" },
          { label: "Mark as Read", command: "read" },
          "sep",
          { label: "Delete Conversation…", command: "delete" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "phone",
    name: "Phone",
    unified: true,
    icon: PhoneIcon,
    component: lazy(() => import("../apps/phone/Phone")),
    defaultSize: { w: 800, h: 580 },
    minSize: { w: 600, h: 420 },
    singleInstance: true,
    menus: [
      {
        title: "File",
        items: [
          { label: "Call", command: "call" },
          { label: "Show Keypad", command: "keypad", shortcut: "⌘K" },
          "sep",
          { label: "Clear Recents", command: "clear" },
        ],
      },
      {
        title: "View",
        items: [
          { label: "All Calls", command: "filter:all", shortcut: "⌘1" },
          { label: "Missed", command: "filter:missed", shortcut: "⌘2" },
          { label: "Voicemail", command: "filter:voicemail", shortcut: "⌘3" },
          { label: "Unknown Callers", command: "filter:unknown", shortcut: "⌘4" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "journal",
    name: "Journal",
    unified: true,
    icon: JournalIcon,
    component: lazy(() => import("../apps/journal/Journal")),
    defaultSize: { w: 860, h: 600 },
    minSize: { w: 600, h: 400 },
    singleInstance: true,
    menus: [
      {
        title: "File",
        items: [
          { label: "New Entry", command: "new", shortcut: "⌘N" },
          { label: "New Journal", command: "new-journal", shortcut: "⇧⌘N" },
          "sep",
          { label: "Bookmark", command: "bookmark", shortcut: "⌘D" },
          { label: "Delete Entry…", command: "delete", shortcut: "⌘⌫" },
        ],
      },
      { title: "View", items: [{ label: "Insights", command: "insights", shortcut: "⌘1" }] },
    ],
    fileTypes: [],
  },
  {
    id: "games",
    name: "Games",
    unified: true,
    icon: GamesIcon,
    component: lazy(() => import("../apps/games/Games")),
    defaultSize: { w: 860, h: 620 },
    minSize: { w: 620, h: 560 },
    singleInstance: true,
    menus: [
      {
        title: "View",
        items: [
          { label: "Home", command: "home", shortcut: "⌘1" },
          { label: "Library", command: "library", shortcut: "⌘2" },
          { label: "Achievements", command: "achievements", shortcut: "⌘3" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "maps",
    name: "Maps",
    unified: true,
    icon: MapsIcon,
    component: lazy(() => import("../apps/maps/Maps")),
    defaultSize: { w: 960, h: 620 },
    minSize: { w: 520, h: 360 },
    singleInstance: false,
    menus: [
      {
        title: "View",
        items: [
          { label: "Zoom In", command: "zoom-in", shortcut: "⌘=" },
          { label: "Zoom Out", command: "zoom-out", shortcut: "⌘-" },
          "sep",
          { label: "Go to Current Location", command: "locate", shortcut: "⌘L" },
          { label: "Show Sidebar", command: "sidebar", shortcut: "⌃⌘S" },
        ],
      },
      { title: "Edit", items: [{ label: "Find", command: "find", shortcut: "⌘F" }] },
    ],
    fileTypes: [],
  },
  {
    id: "photos",
    name: "Photos",
    unified: true,
    icon: PhotosIcon,
    component: lazy(() => import("../apps/photos/Photos")),
    defaultSize: { w: 960, h: 620 },
    minSize: { w: 560, h: 380 },
    singleInstance: true,
    menus: [
      { title: "File", items: [{ label: "Import…", command: "import", shortcut: "⇧⌘I" }] },
      {
        title: "Image",
        items: [
          { label: "Favorite", command: "favorite", shortcut: "." },
          { label: "Rotate Clockwise", command: "rotate", shortcut: "⌘R" },
          { label: "Edit", command: "edit", shortcut: "↩" },
          "sep",
          { label: "Delete Photo", command: "delete", shortcut: "⌘⌫" },
        ],
      },
      {
        title: "View",
        items: [
          { label: "Zoom In", command: "bigger", shortcut: "⌘=" },
          { label: "Zoom Out", command: "smaller", shortcut: "⌘-" },
          "sep",
          { label: "Slideshow", command: "slideshow" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "contacts",
    name: "Contacts",
    unified: true,
    icon: ContactsIcon,
    component: lazy(() => import("../apps/contacts/Contacts")),
    defaultSize: { w: 720, h: 500 },
    minSize: { w: 520, h: 340 },
    singleInstance: true,
    menus: [
      { title: "File", items: [{ label: "New Card", command: "new", shortcut: "⌘N" }] },
      {
        title: "Card",
        items: [
          { label: "Edit Card", command: "edit", shortcut: "⌘L" },
          "sep",
          { label: "Delete Card…", command: "delete", shortcut: "⌘⌫" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "reminders",
    name: "Reminders",
    unified: true,
    icon: RemindersIcon,
    component: lazy(() => import("../apps/reminders/Reminders")),
    defaultSize: { w: 760, h: 520 },
    minSize: { w: 520, h: 340 },
    singleInstance: true,
    menus: [
      {
        title: "File",
        items: [
          { label: "New Reminder", command: "new", shortcut: "⌘N" },
          { label: "New List", command: "new-list", shortcut: "⇧⌘N" },
        ],
      },
      {
        title: "View",
        items: [{ label: "Show Completed", command: "show-completed", shortcut: "⇧⌘H" }],
      },
    ],
    fileTypes: [],
  },
  {
    id: "appstore",
    name: "App Store",
    unified: true,
    icon: AppStoreIcon,
    component: lazy(() => import("../apps/appstore/AppStore")),
    defaultSize: { w: 940, h: 600 },
    minSize: { w: 640, h: 400 },
    singleInstance: true,
    menus: [
      {
        title: "Store",
        items: [
          { label: "Discover", command: "discover", shortcut: "⌘1" },
          { label: "Updates", command: "updates", shortcut: "⌘2" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "activity",
    name: "Activity Monitor",
    unified: true,
    icon: ActivityMonitorIcon,
    component: lazy(() => import("../apps/ActivityMonitor")),
    defaultSize: { w: 760, h: 500 },
    minSize: { w: 520, h: 320 },
    singleInstance: true,
    menus: [
      {
        title: "View",
        items: [
          { label: "CPU", command: "tab:cpu", shortcut: "⌘1" },
          { label: "Memory", command: "tab:memory", shortcut: "⌘2" },
          { label: "Energy", command: "tab:energy", shortcut: "⌘3" },
          { label: "Network", command: "tab:network", shortcut: "⌘4" },
          "sep",
          { label: "Quit Process", command: "kill", shortcut: "⌥⌘Q" },
        ],
      },
    ],
    fileTypes: [],
  },
  {
    id: "clock",
    name: "Clock",
    unified: true,
    icon: ClockIcon,
    component: lazy(() => import("../apps/store/Clock")),
    defaultSize: { w: 640, h: 440 },
    minSize: { w: 460, h: 340 },
    singleInstance: true,
    menus: [],
    fileTypes: [],
    optional: true,
    store: {
      category: "Utilities",
      tagline: "World clock, alarms, stopwatch and timers",
      description:
        "See the time in cities around the world, set alarms that notify you, time laps with the stopwatch and count down with timers.",
      size: "2.1 MB",
    },
  },
  {
    id: "weather",
    name: "Weather",
    unified: true,
    icon: WeatherIcon,
    component: lazy(() => import("../apps/store/Weather")),
    defaultSize: { w: 760, h: 520 },
    minSize: { w: 520, h: 380 },
    singleInstance: true,
    menus: [],
    fileTypes: [],
    optional: true,
    store: {
      category: "Weather",
      tagline: "Live forecasts for your cities",
      description:
        "Current conditions, hourly and ten-day forecasts for the cities you follow, from Open-Meteo, with no account needed.",
      size: "3.4 MB",
    },
  },
  {
    id: "stickies",
    name: "Stickies",
    icon: StickiesIcon,
    component: lazy(() => import("../apps/store/Stickies")),
    defaultSize: { w: 680, h: 460 },
    minSize: { w: 360, h: 260 },
    singleInstance: true,
    menus: [{ title: "File", items: [{ label: "New Note", command: "new", shortcut: "⌘N" }] }],
    fileTypes: [],
    optional: true,
    store: {
      category: "Productivity",
      tagline: "Quick notes in bright colours",
      description: "Jot things down on coloured notes that stay where you left them.",
      size: "0.9 MB",
    },
  },
  {
    id: "settings",
    name: "System Settings",
    unified: true,
    icon: SettingsIcon,
    component: lazy(() => import("../apps/settings/Settings")),
    defaultSize: { w: 760, h: 640 },
    minSize: { w: 560, h: 400 },
    singleInstance: true,
    menus: [],
    fileTypes: [],
  },
  {
    id: "info",
    name: "Info",
    icon: InfoIcon,
    component: lazy(() => import("../apps/Info")),
    defaultSize: { w: 280, h: 380 },
    minSize: { w: 260, h: 300 },
    singleInstance: false,
    menus: [],
    fileTypes: [],
    hidden: true,
  },
  {
    id: "about",
    name: "About This Mac",
    unified: true,
    icon: AboutIcon,
    component: lazy(() => import("../apps/About")),
    defaultSize: { w: 290, h: 380 },
    minSize: { w: 290, h: 380 },
    singleInstance: true,
    menus: [],
    fileTypes: [],
    hidden: true,
  },
];

/** The groups the Apps view sorts applications into. */
export const APP_CATEGORIES = [
  "Productivity",
  "Social",
  "Creativity",
  "Entertainment",
  "Information",
  "Utilities",
] as const;
export type AppCategory = (typeof APP_CATEGORIES)[number];
const CATEGORY: Record<AppCategory, string> = {
  Productivity: "notes calendar reminders mail contacts textedit stickies",
  Social: "messages phone",
  Creativity: "photos preview journal",
  Entertainment: "music games",
  Information: "safari maps weather",
  Utilities: "finder terminal calculator activity appstore clock settings",
};
export const categoryOf = (app: AppDef): AppCategory =>
  APP_CATEGORIES.find((c) => CATEGORY[c].split(" ").includes(app.id)) ?? "Utilities";

export function getApp(id: string): AppDef {
  const app = APPS.find((a) => a.id === id);
  if (!app) throw new Error(`Unknown app: ${id}`);
  return app;
}

/** Whether an App Store app has been installed. */
export const isInstalled = (app: AppDef) => !app.optional || useSettings.getState().installed.includes(app.id);

export const visibleApps = () => APPS.filter((a) => !a.hidden && isInstalled(a));

const opens = (app: AppDef, mime: string) =>
  app.fileTypes.some((type) => (type.endsWith("/") ? mime.startsWith(type) : mime === type));

export const appForMime = (mime: string) => APPS.find((a) => opens(a, mime));

/** Every app that can open a file, default first; the Open With submenu. Text-like files can always go to TextEdit. */
export function appsForMime(mime: string) {
  const textual = /^text\/|json|xml|javascript|typescript/.test(mime);
  return APPS.filter((a) => !a.hidden && (opens(a, mime) || (a.id === "textedit" && textual)));
}

/** Every command in a menu tree, submenus included. */
export const flattenMenu = (items: MenuEntry[]): MenuCommand[] =>
  items.flatMap((item) => (item === "sep" ? [] : item.items ? flattenMenu(item.items) : [item]));

/** Commands that act on text when a text field has focus, and go to the window otherwise. */
export const EDIT_COMMANDS = new Set(["undo", "redo", "cut", "copy", "paste", "select-all"]);

/** The standard Edit menu for apps that do not define their own. */
const EDIT_MENU: MenuDef = {
  title: "Edit",
  items: [
    { label: "Undo", command: "undo", shortcut: "⌘Z" },
    { label: "Redo", command: "redo", shortcut: "⇧⌘Z" },
    "sep",
    { label: "Cut", command: "cut", shortcut: "⌘X" },
    { label: "Copy", command: "copy", shortcut: "⌘C" },
    { label: "Paste", command: "paste", shortcut: "⌘V" },
    { label: "Select All", command: "select-all", shortcut: "⌘A" },
  ],
};

/**
 * Full menu bar for an app in AppKit order: the app menu, File, Edit (the standard one unless the app has
 * its own), the app's other menus, then the shared Window and Help menus.
 */
export function menusFor(app: AppDef): MenuDef[] {
  const own = app.menus;
  const hasEdit = own.some((m) => m.title === "Edit");
  const fileAt = own[0]?.title === "File" ? 1 : 0;
  const middle = hasEdit ? own : [...own.slice(0, fileAt), EDIT_MENU, ...own.slice(fileAt)];
  return [
    {
      title: app.name,
      items: [
        { label: `About ${app.name}`, command: "about-app" },
        "sep",
        { label: "System Settings…", command: "settings", shortcut: "⌘," },
        "sep",
        { label: `Hide ${app.name}`, command: "hide", shortcut: "⌘H" },
        { label: "Hide Others", command: "hide-others", shortcut: "⌥⌘H" },
        { label: "Show All", command: "show-all" },
        "sep",
        { label: `Quit ${app.name}`, command: "quit", shortcut: "⌘Q" },
      ],
    },
    ...middle,
    {
      title: "Window",
      items: [
        { label: "Minimize", command: "minimize", shortcut: "⌘M" },
        { label: "Zoom", command: "zoom" },
        { label: "Fill", command: "tile:fill" },
        { label: "Center", command: "tile:center" },
        "sep",
        {
          label: "Move & Resize",
          command: "",
          items: [
            { label: "Left", command: "tile:left" },
            { label: "Right", command: "tile:right" },
            { label: "Top", command: "tile:top" },
            { label: "Bottom", command: "tile:bottom" },
            "sep",
            { label: "Top Left", command: "tile:tl" },
            { label: "Top Right", command: "tile:tr" },
            { label: "Bottom Left", command: "tile:bl" },
            { label: "Bottom Right", command: "tile:br" },
            "sep",
            { label: "Return to Previous Size", command: "tile:restore" },
          ],
        },
        { label: "Full Screen", command: "fullscreen", shortcut: "⌃⌘F" },
        "sep",
        { label: "Cycle Through Windows", command: "cycle", shortcut: "⌘`" },
        "sep",
        { label: "Close Window", command: "close", shortcut: "⌘W" },
        "sep",
        { label: "Bring All to Front", command: "bring-all" },
      ],
    },
    { title: "Help", items: [{ label: `${app.name} Help`, command: "help" }] },
  ];
}

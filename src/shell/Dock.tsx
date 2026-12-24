import { type MotionValue, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import {
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useShallow } from "zustand/react/shallow";
import { getApp, visibleApps } from "../os/apps";
import { confirmEmptyTrash } from "../os/fileops";
import { APPLICATIONS, children as childrenOf, displayName, findChild, HOME, TRASH, useFs } from "../os/fs";
import { activateApp } from "../os/hotkeys";
import { useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import { openNode, useWindows } from "../os/windows";
import { AppIcon } from "../ui/AppIcon";
import { AppsIcon, TrashIcon } from "../ui/AppIcons";
import { allowDrop, dropInto } from "../ui/dnd";
import { NodeGlyph } from "../ui/FileIcon";
import type { MenuItem } from "../ui/Menu";

interface ItemProps {
  label: string;
  pointer: MotionValue<number>;
  running?: boolean;
  onClick: (e: MouseEvent<HTMLElement>) => void;
  menu?: () => MenuItem[];
  onDrop?: (e: React.DragEvent) => void;
  /** App id, for icons that can be dragged to another place in the Dock. */
  appId?: string;
  /** Its own panel is showing, so the name stays away. */
  open?: boolean;
  children: ReactNode;
}

/** Opens a Dock menu just past the Dock edge, centred on the icon, as macOS does. */
function openDockMenu(e: MouseEvent<HTMLElement>, items: MenuItem[]) {
  const position = useSettings.getState().dock.position;
  const icon = e.currentTarget.getBoundingClientRect();
  const bar = e.currentTarget.closest("nav")?.getBoundingClientRect() ?? icon;
  const at = {
    bottom: { clientX: icon.left + icon.width / 2, clientY: bar.top },
    left: { clientX: bar.right, clientY: icon.top + icon.height / 2 },
    right: { clientX: bar.left, clientY: icon.top + icon.height / 2 },
  }[position];
  useSystem.getState().openContextMenu({ ...at, preventDefault: () => e.preventDefault() }, items, position);
}

const DRAG_TYPE = "application/x-dock";

/** Moves an app to where another one is; the ones between shift along. */
function reorder(appId: string, over: string) {
  if (appId === over) return;
  const { dockOrder, set } = useSettings.getState();
  // Apps the saved order has never seen (App Store installs) sit at the end, as they do on screen.
  const order = [...dockOrder, ...visibleApps().flatMap(({ id }) => (dockOrder.includes(id) ? [] : id))];
  const rest = order.filter((id) => id !== appId);
  const at = rest.indexOf(over) + (order.indexOf(appId) < order.indexOf(over) ? 1 : 0);
  set({ dockOrder: [...rest.slice(0, at), appId, ...rest.slice(at)] });
}

/** The app being dragged along the Dock; dragover cannot read the payload, so it is kept here. */
let dragged: string | null = null;

function DockItem({ label, pointer, running = false, onClick, menu, onDrop, appId, open, children }: ItemProps) {
  const { size, magnify, position } = useSettings((s) => s.dock);
  const menuOpen = useSystem((s) => s.contextMenu !== null);
  const vertical = position !== "bottom";
  const ref = useRef<HTMLButtonElement>(null);
  const distance = useTransform(pointer, (p) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return Number.POSITIVE_INFINITY;
    return p - (vertical ? r.top + r.height / 2 : r.left + r.width / 2);
  });
  const target = useTransform(distance, [-size * 2.5, 0, size * 2.5], [size, size * magnify, size], { clamp: true });
  const scaled = useSpring(target, { mass: 0.1, stiffness: 180, damping: 14 });

  // Bounce once when the app goes from not running to running.
  const [bounce, setBounce] = useState(false);
  const wasRunning = useRef(running);
  useEffect(() => {
    if (running && !wasRunning.current) setBounce(true);
    wasRunning.current = running;
  }, [running]);
  const hop = { bottom: { y: [0, -22, 0, -10, 0] }, left: { x: [0, 22, 0, 10, 0] }, right: { x: [0, -22, 0, -10, 0] } };

  // The slot only grows along the Dock, so neighbours make room while the bar keeps its thickness;
  // the magnified icon is anchored to the screen edge and rises out of the bar.
  const slot = vertical ? { width: size, height: scaled } : { width: scaled, height: size };
  const anchor = {
    bottom: "items-end justify-center",
    left: "items-center justify-start",
    right: "items-center justify-end",
  }[position];
  const tooltip = { bottom: "bottom-full mb-3", left: "left-full ml-3", right: "right-full mr-3" }[position];
  const dot = { bottom: "-bottom-[6px]", left: "-left-[6px]", right: "-right-[6px]" }[position];

  return (
    <motion.button
      ref={ref}
      type="button"
      aria-label={label}
      className={`group relative flex ${anchor}`}
      style={slot}
      animate={bounce ? hop[position] : {}}
      transition={{ duration: 0.9 }}
      onAnimationComplete={() => setBounce(false)}
      onClick={onClick}
      onContextMenu={menu && ((e) => openDockMenu(e, menu()))}
      draggable={appId !== undefined}
      // motion types its own drag handlers over the DOM ones, hence the capture variant.
      onDragStartCapture={(e: DragEvent<HTMLElement>) => {
        if (!appId) return;
        dragged = appId;
        e.dataTransfer.setData(DRAG_TYPE, appId);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEndCapture={() => {
        dragged = null;
        // A drag swallows the mouse events that would have shrunk the icons again.
        pointer.set(Number.POSITIVE_INFINITY);
      }}
      onDragOver={(e) => {
        if (dragged && appId) {
          e.preventDefault();
          reorder(dragged, appId);
        } else if (onDrop) allowDrop(e);
      }}
      onDrop={onDrop}
    >
      <motion.span className="relative block shrink-0" style={{ width: scaled, height: scaled }}>
        {children}
        {!menuOpen && !open && (
          <span
            className={`glass-thick pointer-events-none absolute hidden whitespace-nowrap rounded-full px-3 py-1 text-[13px] text-fg group-hover:block ${tooltip}`}
          >
            {label}
          </span>
        )}
      </motion.span>
      {running && (
        <span
          aria-hidden="true"
          className={`absolute size-[5px] rounded-full bg-black/80 shadow-[0_0_0_0.5px_rgb(255_255_255/0.5)] dark:bg-white/90 dark:shadow-none ${dot}`}
        />
      )}
    </motion.button>
  );
}

/** The macOS Dock menu: the app's windows, an Options submenu, then window and app actions. */
function appMenu(appId: string): MenuItem[] {
  const { wins, focusedId, focus, open, hide, quit } = useWindows.getState();
  const { unpinned, loginItems, set } = useSettings.getState();
  const kept = !unpinned.includes(appId);
  const atLogin = loginItems.includes(appId);
  const toggle = (list: string[], inList: boolean) => (inList ? list.filter((id) => id !== appId) : [...list, appId]);
  // With more than one desktop, Options → Assign To moves the app's windows to another Space.
  const desktops = useWindows.getState().spaces.filter((sp) => sp.kind === "desktop");
  const ownWins = wins.filter((w) => w.appId === appId && !w.fullscreen);
  const assign: MenuItem[] =
    desktops.length > 1 && ownWins.length
      ? [
          "sep",
          ...desktops.map((sp, i) => ({
            label: `Desktop ${i + 1}`,
            checked: ownWins.every((w) => w.space === sp.id),
            onSelect: () => {
              for (const w of ownWins) useWindows.getState().moveToSpace(w.id, sp.id);
            },
          })),
        ]
      : [];
  const options: MenuItem = {
    label: "Options",
    items: [
      { label: "Keep in Dock", checked: kept, onSelect: () => set({ unpinned: toggle(unpinned, !kept) }) },
      { label: "Open at Login", checked: atLogin, onSelect: () => set({ loginItems: toggle(loginItems, atLogin) }) },
      ...assign,
      "sep",
      { label: "Show in Finder", onSelect: () => open("finder", { dirId: APPLICATIONS }) },
    ],
  };
  const own = wins.filter((w) => w.appId === appId);
  if (own.length === 0) return [options, "sep", { label: "Open", onSelect: () => activateApp(appId) }];
  return [
    ...own.map((w) => ({ label: w.title, checked: w.id === focusedId, onSelect: () => focus(w.id) })),
    "sep",
    options,
    "sep",
    { label: "Show All Windows", onSelect: () => useSystem.getState().showAppWindows(appId) },
    { label: "Hide", onSelect: () => hide(appId) },
    { label: "Quit", onSelect: () => quit(appId) },
  ];
}

export function Dock() {
  const dock = useSettings((s) => s.dock);
  const unpinned = useSettings((s) => s.unpinned);
  const runningIds = useWindows(useShallow((s) => [...new Set(s.wins.map((w) => w.appId))]));
  const minimized = useWindows(useShallow((s) => s.wins.filter((w) => w.minimized).map((w) => w.id)));
  const trashFull = useFs((s) => Object.values(s.nodes).some((n) => n.parentId === TRASH));
  const pointer = useMotionValue(Number.POSITIVE_INFINITY);
  const [revealed, setRevealed] = useState(false);
  const vertical = dock.position !== "bottom";
  const { open, focus } = useWindows.getState();
  const order = useSettings((s) => s.dockOrder);
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  const apps = visibleApps()
    .filter((app) => app.id !== "finder" && (!unpinned.includes(app.id) || runningIds.includes(app.id)))
    .sort((a, b) => rank(a.id) - rank(b.id));
  const finder = getApp("finder");

  const place = {
    bottom: "bottom-1 left-1/2 -translate-x-1/2 flex-row items-end",
    left: "left-1 top-1/2 -translate-y-1/2 flex-col items-start",
    right: "right-1 top-1/2 -translate-y-1/2 flex-col items-end",
  }[dock.position];
  const hidden = { bottom: "translate-y-[150%]", left: "-translate-x-[150%]", right: "translate-x-[150%]" }[
    dock.position
  ];
  const hotZone = {
    bottom: "inset-x-0 bottom-0 h-1.5",
    left: "inset-y-0 left-0 w-1.5",
    right: "inset-y-0 right-0 w-1.5",
  }[dock.position];
  // Full-screen Spaces hide the Dock the same way autohide does.
  const fullscreen = useWindows((s) => s.spaces.find((sp) => sp.id === s.space)?.kind === "full");
  const autohide = dock.autohide || fullscreen;
  const isHidden = autohide && !revealed;

  return (
    <>
      {autohide && <div className={`fixed z-[999] ${hotZone}`} onMouseEnter={() => setRevealed(true)} />}
      <nav
        aria-label="Dock"
        className={`glass fixed z-[999] flex gap-1.5 rounded-[30px] p-[7px] transition-transform duration-300 ${place} ${
          isHidden ? hidden : ""
        }`}
        onMouseMove={(e) => pointer.set(vertical ? e.clientY : e.clientX)}
        onMouseLeave={() => {
          pointer.set(Number.POSITIVE_INFINITY);
          setRevealed(false);
        }}
      >
        <DockItem
          label="Finder"
          pointer={pointer}
          running={runningIds.includes("finder")}
          onClick={() => activateApp("finder")}
          menu={() => appMenu("finder")}
        >
          <AppIcon app={finder} />
        </DockItem>
        <DockItem label="Apps" pointer={pointer} onClick={() => useSystem.getState().toggleSpotlight("apps")}>
          <AppsIcon />
        </DockItem>
        {apps.map((app) => (
          <DockItem
            key={app.id}
            appId={app.id}
            label={app.name}
            pointer={pointer}
            running={runningIds.includes(app.id)}
            onClick={() => activateApp(app.id)}
            menu={() => appMenu(app.id)}
          >
            <AppIcon app={app} />
          </DockItem>
        ))}
        <div
          className={`self-stretch bg-black/10 dark:bg-white/15 ${vertical ? "mx-2 my-0.5 h-px" : "mx-0.5 my-2 w-px"}`}
        />
        {minimized.map((id) => (
          <MinimizedItem key={id} id={id} pointer={pointer} onClick={() => focus(id)} />
        ))}
        <DownloadsStack pointer={pointer} />
        <DockItem
          label="Trash"
          pointer={pointer}
          onClick={() => open("finder", { dirId: TRASH })}
          menu={() => [
            { label: "Open", onSelect: () => open("finder", { dirId: TRASH }) },
            { label: "Empty Trash", disabled: !trashFull, onSelect: () => confirmEmptyTrash(null) },
          ]}
          onDrop={(e) => dropInto(e, TRASH)}
        >
          <TrashIcon full={trashFull} />
        </DockItem>
      </nav>
    </>
  );
}

const STACK_W = 340;

/** The Downloads stack: its newest files in a glass grid that opens over the Dock. */
function DownloadsStack({ pointer }: { pointer: MotionValue<number> }) {
  const nodes = useFs((s) => s.nodes);
  const position = useSettings((s) => s.dock.position);
  // Where the panel hangs, or null while it is closed.
  const [at, setAt] = useState<CSSProperties | null>(null);
  const folder = findChild(nodes, HOME, "Downloads");
  if (!folder) return null;
  const files = childrenOf(nodes, folder.id).sort((a, b) => b.modifiedAt - a.modifiedAt);
  const toggle = (e: MouseEvent<HTMLElement>) => {
    if (at) return setAt(null);
    const icon = e.currentTarget.getBoundingClientRect();
    const bar = e.currentTarget.closest("nav")?.getBoundingClientRect() ?? icon;
    pointer.set(Number.POSITIVE_INFINITY);
    setAt(
      {
        bottom: { left: icon.left + icon.width / 2 - STACK_W / 2, bottom: innerHeight - bar.top + 10 },
        left: { left: bar.right + 10, bottom: innerHeight - icon.bottom },
        right: { right: innerWidth - bar.left + 10, bottom: innerHeight - icon.bottom },
      }[position],
    );
  };
  const show = (id: string) => {
    setAt(null);
    openNode(id);
  };
  return (
    <>
      <DockItem
        label="Downloads"
        open={at !== null}
        pointer={pointer}
        onClick={toggle}
        onDrop={(e) => dropInto(e, folder.id)}
        menu={() => [{ label: "Open", onSelect: () => openNode(folder.id) }]}
      >
        <NodeGlyph node={folder} />
      </DockItem>
      {at &&
        // Out of the Dock: inside its glass a panel cannot blur the desktop, nor catch clicks beyond the bar.
        createPortal(
          // React events bubble through portals; the Dock would magnify under a pointer that is not over it.
          <div role="presentation" onMouseMove={(e) => e.stopPropagation()}>
            <div className="fixed inset-0 z-[998]" onMouseDown={() => setAt(null)} />
            <motion.section
              aria-label="Downloads"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              style={{ ...at, width: STACK_W }}
              className="glass-thick fixed z-[1000] origin-bottom rounded-[26px] p-3"
            >
              <div className="flex items-center justify-between px-1.5 pb-2">
                <b className="font-semibold text-[14px]">Downloads</b>
                <button type="button" className="text-accent" onClick={() => show(folder.id)}>
                  Open in Finder
                </button>
              </div>
              <div className="grid max-h-[300px] grid-cols-4 gap-1 overflow-y-auto">
                {files.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    className="flex flex-col items-center gap-1 rounded-[14px] p-1.5 text-[11px] hover:bg-hover"
                    onClick={() => show(node.id)}
                  >
                    <span className="size-12">
                      <NodeGlyph node={node} />
                    </span>
                    <span className="line-clamp-2 max-w-full break-words">{displayName(node)}</span>
                  </button>
                ))}
              </div>
              {!files.length && <p className="py-8 text-center text-muted">No Downloads</p>}
            </motion.section>
          </div>,
          document.body,
        )}
    </>
  );
}

function MinimizedItem({ id, pointer, onClick }: { id: string; pointer: MotionValue<number>; onClick: () => void }) {
  const win = useWindows((s) => s.wins.find((w) => w.id === id));
  if (!win) return null;
  return (
    <DockItem label={win.title} pointer={pointer} onClick={onClick}>
      <div className="relative size-full p-[6%]">
        <div className="size-full overflow-hidden rounded-[5px] bg-[var(--window-solid)] shadow-[0_0_0_0.5px_rgb(0_0_0/0.3),0_2px_6px_rgb(0_0_0/0.3)]">
          <div className="flex gap-[6%] p-[8%]">
            {["#ff5f57", "#febc2e", "#28c840"].map((color) => (
              <span key={color} className="aspect-square w-[12%] rounded-full" style={{ background: color }} />
            ))}
          </div>
        </div>
        <span className="absolute right-0 bottom-0 size-[46%]">
          <AppIcon app={getApp(win.appId)} />
        </span>
      </div>
    </DockItem>
  );
}

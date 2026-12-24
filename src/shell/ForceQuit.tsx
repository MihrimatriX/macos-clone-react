import { X } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { getApp } from "../os/apps";
import { confirm } from "../os/dialogs";
import { useSystem } from "../os/system";
import { useWindows } from "../os/windows";
import { AppIcon } from "../ui/AppIcon";

/** ⌥⌘⎋: the list of running apps, to close one without its asking to save. */
function Panel() {
  // Finder never stops running; it can only be relaunched.
  const running = useWindows(useShallow((s) => [...new Set([...s.wins.map((w) => w.appId), "finder"])]));
  const close = useSystem((s) => s.closeOverlay);
  const [selected, setSelected] = useState<string | undefined>(running[0]);
  const chosen = running.find((id) => id === selected);
  const action = chosen === "finder" ? "Relaunch" : "Force Quit";
  const quit = async () => {
    if (!chosen) return;
    const [question, detail] =
      chosen === "finder"
        ? ["Do you want to relaunch the Finder?", "Its windows will close."]
        : [`Do you want to force ${getApp(chosen).name} to quit?`, "You will lose any unsaved changes."];
    if (!(await confirm(null, question, detail, action))) return;
    for (const w of useWindows.getState().wins.filter((win) => win.appId === chosen)) useWindows.getState().close(w.id);
  };
  return (
    <motion.section
      aria-label="Force Quit Applications"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18 }}
      className="glass-thick fixed top-[22vh] left-1/2 z-[2001] flex w-[340px] -translate-x-1/2 flex-col gap-3 rounded-[26px] p-4"
    >
      <header className="flex items-center gap-2">
        <button type="button" aria-label="Close" className="light traffic bg-[#ff5f57]" onClick={close}>
          <X />
        </button>
        <b className="flex-1 pr-4 text-center font-semibold">Force Quit Applications</b>
      </header>
      <p className="text-xs">If an app doesn’t respond for a while, select its name and click Force Quit.</p>
      <ul className="group-box h-44 overflow-y-auto p-1">
        {running.map((id) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={id === chosen}
              className={`flex h-8 w-full items-center gap-2 rounded-[10px] px-2 text-left ${id === chosen ? "bg-accent text-white" : ""}`}
              onClick={() => setSelected(id)}
              onDoubleClick={quit}
            >
              <span className="size-5">
                <AppIcon app={getApp(id)} />
              </span>
              {getApp(id).name}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn-primary self-end" disabled={!chosen} onClick={quit}>
        {action}
      </button>
    </motion.section>
  );
}

export function ForceQuit() {
  return useSystem((s) => s.overlay === "force-quit") ? <Panel /> : null;
}

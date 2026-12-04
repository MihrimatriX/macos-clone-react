import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { AppDef } from "../os/apps";
import type { AlertOptions, AlertResult } from "../os/dialogs";
import { AppIcon } from "./AppIcon";

/**
 * Tahoe alert: the app icon on top, a bold centred title, the message, then capsule buttons. Two buttons sit
 * side by side; three or more stack, as in macOS 26. Return presses the default button, Escape the cancel one.
 */
export function AlertView({
  app,
  options,
  onDone,
}: {
  app: AppDef;
  options: AlertOptions;
  onDone: (result: AlertResult) => void;
}) {
  const buttons = options.buttons ?? [{ label: "OK", role: "default" as const }];
  const [suppressed, setSuppressed] = useState(options.suppressionChecked ?? false);
  const press = (button: number) => onDone({ button, suppressed });
  const cancel = buttons.findIndex((b) => b.role === "cancel");
  const stacked = buttons.length > 2;
  // Left to right on screen is the reverse of AppKit's rightmost-first order.
  const order = stacked ? buttons.map((_, i) => i) : buttons.map((_, i) => buttons.length - 1 - i);

  return (
    <div
      className="flex flex-col items-center gap-3 text-center"
      onKeyDown={(e) => {
        if (e.key === "Escape" && cancel >= 0) {
          e.stopPropagation();
          press(cancel);
        }
      }}
    >
      <div className="relative size-14">
        <AppIcon app={app} />
        {options.caution && (
          <span className="absolute -right-1.5 -bottom-1.5 grid size-7 place-items-center rounded-full bg-[#ffcc00] text-black shadow">
            <TriangleAlert size={16} strokeWidth={2.5} />
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <p className="font-bold text-[13px]">{options.title}</p>
        {options.message && <p className="whitespace-pre-line text-[11px] text-muted">{options.message}</p>}
      </div>
      {options.suppression && (
        <label className="flex items-center gap-2 self-start text-[11px]">
          <input type="checkbox" checked={suppressed} onChange={(e) => setSuppressed(e.target.checked)} />
          {options.suppression}
        </label>
      )}
      <div className={`mt-1 grid w-full gap-2 ${stacked ? "grid-cols-1" : buttons.length === 2 ? "grid-cols-2" : ""}`}>
        {order.map((i) => {
          const button = buttons[i];
          if (!button) return null;
          const primary = button.role === "default" || button.role === "destructive";
          return (
            <button
              key={button.label}
              type="button"
              // biome-ignore lint/a11y/noAutofocus: an alert's default button takes focus, as in AppKit
              autoFocus={primary}
              className={`${primary ? "btn-primary" : "btn"} ${button.role === "destructive" ? "btn-danger" : ""} h-7 w-full`}
              onClick={() => press(i)}
            >
              {button.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

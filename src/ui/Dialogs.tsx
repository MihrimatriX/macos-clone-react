import { useShallow } from "zustand/react/shallow";
import { getApp } from "../os/apps";
import { type Dialog, useDialogs } from "../os/dialogs";
import { activeAppId, useWindows } from "../os/windows";
import { AlertView } from "./Alert";
import { OpenPanel, SavePanel } from "./FilePanel";
import { Sheet } from "./Sheet";

function DialogView({ dialog, appId, centered }: { dialog: Dialog; appId: string; centered: boolean }) {
  const dismiss = useDialogs((s) => s.dismiss);
  if (dialog.kind === "alert")
    return (
      <Sheet width={272} centered={centered} className="p-4">
        <AlertView
          app={getApp(dialog.options.iconApp ?? appId)}
          options={dialog.options}
          onDone={(result) => {
            dismiss(dialog.id);
            dialog.resolve(result);
          }}
        />
      </Sheet>
    );
  const done =
    <T,>(resolve: (value: T) => void) =>
    (value: T) => {
      dismiss(dialog.id);
      resolve(value);
    };
  return (
    <Sheet width={600} centered={centered} className="p-3">
      {dialog.kind === "open" ? (
        <OpenPanel options={dialog.options} onDone={done(dialog.resolve)} />
      ) : (
        <SavePanel winId={dialog.winId} options={dialog.options} onDone={done(dialog.resolve)} />
      )}
    </Sheet>
  );
}

/** Sheets owned by one window; rendered inside it so they move, minimise and close with it. */
export function WindowDialogs({ winId, appId }: { winId: string; appId: string }) {
  const dialogs = useDialogs(useShallow((s) => s.dialogs.filter((d) => d.winId === winId)));
  return dialogs.map((d) => <DialogView key={d.id} dialog={d} appId={appId} centered={false} />);
}

/** App-modal dialogs with no owning window, centred on screen. */
export function ScreenDialogs() {
  const dialogs = useDialogs(useShallow((s) => s.dialogs.filter((d) => d.winId === null)));
  const appId = useWindows(activeAppId);
  return dialogs.map((d) => <DialogView key={d.id} dialog={d} appId={appId} centered />);
}

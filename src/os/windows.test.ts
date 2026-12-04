import { beforeEach, expect, test } from "bun:test";
import { useDialogs } from "./dialogs";
import { workArea } from "./screen";
import { useSettings } from "./settings";
import { activeAppId, FIRST_SPACE, useWindows } from "./windows";

beforeEach(() => {
  useWindows.setState({
    wins: [],
    focusedId: null,
    topZ: 0,
    spaces: [{ id: FIRST_SPACE, kind: "desktop" }],
    space: FIRST_SPACE,
    desktop: FIRST_SPACE,
  });
  useDialogs.setState({ dialogs: [] });
});
const wm = () => useWindows.getState();

test("open focuses the new window and stacks it on top", () => {
  const a = wm().open("finder");
  const b = wm().open("terminal");
  expect(wm().focusedId).toBe(b);
  wm().focus(a);
  const [winA, winB] = wm().wins;
  expect(winA && winB && winA.z > winB.z).toBe(true);
  expect(activeAppId(wm())).toBe("finder");
});

test("single-instance apps reuse their window", () => {
  const first = wm().open("settings");
  const second = wm().open("settings", { pane: "Dock" });
  expect(second).toBe(first);
  expect(wm().wins).toHaveLength(1);
  expect(wm().wins[0]?.props.pane).toBe("Dock");
});

test("minimize and close move focus to the next visible window", () => {
  const a = wm().open("finder");
  const b = wm().open("finder");
  wm().minimize(b);
  expect(wm().focusedId).toBe(a);
  wm().close(a);
  expect(wm().focusedId).toBeNull();
  wm().focus(b);
  expect(wm().wins[0]?.minimized).toBe(false);
});

test("dirty windows ask before closing", () => {
  const id = wm().open("textedit");
  wm().update(id, { dirty: true });
  wm().requestClose(id);
  wm().requestClose(id);
  const sheets = useDialogs.getState().dialogs;
  expect(sheets).toHaveLength(1);
  expect(sheets[0]?.winId).toBe(id);
  expect(wm().wins).toHaveLength(1);
});

test("closing a window cancels its open sheets", async () => {
  const id = wm().open("textedit");
  wm().update(id, { dirty: true });
  wm().requestClose(id);
  const sheet = useDialogs.getState().dialogs[0];
  wm().close(id);
  expect(useDialogs.getState().dialogs).toHaveLength(0);
  expect(sheet?.kind).toBe("alert");
});

test("cycle brings the app's bottom window to the front", () => {
  const a = wm().open("finder");
  wm().open("finder");
  wm().cycle("finder");
  expect(wm().focusedId).toBe(a);
});

test("quit closes every window of the app", () => {
  wm().open("finder");
  wm().open("finder");
  wm().open("terminal");
  wm().quit("finder");
  expect(wm().wins.map((w) => w.appId)).toEqual(["terminal"]);
});

test("full screen gives a window its own Space and leaving it returns to the desktop", () => {
  const id = wm().open("safari");
  wm().toggleFullscreen(id);
  expect(wm().spaces.map((sp) => sp.kind)).toEqual(["desktop", "full"]);
  expect(wm().space).toBe(`full-${id}`);
  // New windows opened meanwhile go to the desktop, which comes back on screen.
  const other = wm().open("terminal");
  expect(wm().wins.find((w) => w.id === other)?.space).toBe(FIRST_SPACE);
  expect(wm().space).toBe(FIRST_SPACE);
  wm().focus(id);
  expect(wm().space).toBe(`full-${id}`);
  wm().toggleFullscreen(id);
  expect(wm().spaces).toHaveLength(1);
  expect(wm().wins.find((w) => w.id === id)).toMatchObject({ fullscreen: false, space: FIRST_SPACE });
});

test("closing a full-screen window removes its Space", () => {
  const id = wm().open("safari");
  wm().toggleFullscreen(id);
  wm().close(id);
  expect(wm().spaces).toHaveLength(1);
  expect(wm().space).toBe(FIRST_SPACE);
});

test("removing a desktop moves its windows to the remaining one", () => {
  wm().addSpace();
  const second = wm().spaces[1]?.id ?? "";
  wm().switchSpace(second);
  const id = wm().open("finder");
  expect(wm().wins[0]?.space).toBe(second);
  wm().stepSpace(-1);
  expect(wm().space).toBe(FIRST_SPACE);
  expect(wm().focusedId).toBeNull();
  wm().removeSpace(second);
  expect(wm().wins.find((w) => w.id === id)?.space).toBe(FIRST_SPACE);
  // The last desktop cannot be removed.
  wm().removeSpace(FIRST_SPACE);
  expect(wm().spaces).toHaveLength(1);
});

test("tiling fills half the work area and Return to Previous Size restores the frame", () => {
  useSettings.setState({ tileMargins: false });
  const id = wm().open("finder");
  const before = wm().wins[0];
  wm().tile(id, "left");
  const area = workArea();
  expect(wm().wins[0]).toMatchObject({ x: area.x, y: area.y, w: Math.round(area.w / 2), h: area.h });
  wm().tile(id, "br");
  expect(wm().wins[0]?.restore).toMatchObject({ w: before?.w, h: before?.h });
  wm().tile(id, "restore");
  expect(wm().wins[0]).toMatchObject({ x: before?.x, y: before?.y, w: before?.w, h: before?.h, restore: null });
});

test("Hide Others and Bring All to Front", () => {
  const a = wm().open("finder");
  const b = wm().open("terminal");
  wm().hideOthers("terminal");
  expect(wm().wins.find((w) => w.id === a)?.hidden).toBe(true);
  wm().showAll();
  wm().bringAllToFront("finder");
  expect(wm().focusedId).toBe(a);
  expect((wm().wins.find((w) => w.id === a)?.z ?? 0) > (wm().wins.find((w) => w.id === b)?.z ?? 0)).toBe(true);
});

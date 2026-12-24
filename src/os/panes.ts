/** System Settings panes with the words people look for them by; Settings and Spotlight both search these. */
export const PANE_KEYWORDS: Record<string, string> = {
  "Wi-Fi": "network internet wireless",
  Bluetooth: "devices keyboard mouse headphones",
  General: "about software update storage date time login items",
  Appearance: "dark light accent color icon widget style liquid glass tinted clear folder sidebar scroll",
  "Control Center": "controls modules reset",
  "Menu Bar": "battery clock background hide",
  "Desktop & Dock": "stage manager hot corners windows tiling size magnification",
  Displays: "brightness night shift resolution",
  Wallpaper: "background desktop picture",
  Spotlight: "search clipboard quick keys",
  Notifications: "alerts banners previews",
  Sound: "volume output alert",
  Focus: "do not disturb",
  "Lock Screen": "screen saver password",
  "Users & Groups": "account avatar name",
  Keyboard: "repeat shortcuts",
  "Transfer or Reset": "erase factory",
};

export const findPanes = (query: string) => {
  const q = query.trim().toLowerCase();
  return Object.keys(PANE_KEYWORDS).filter((name) => `${name} ${PANE_KEYWORDS[name]}`.toLowerCase().includes(q));
};

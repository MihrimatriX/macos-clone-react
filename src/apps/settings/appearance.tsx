import type { ReactNode } from "react";
import { getApp } from "../../os/apps";
import {
  ACCENTS,
  type Appearance,
  type GlassLook,
  type IconShade,
  type IconStyle,
  type SidebarSize,
  useSettings,
} from "../../os/settings";
import { WALLPAPERS } from "../../os/wallpapers";
import { AppIcon } from "../../ui/AppIcon";
import { Segmented } from "../../ui/Segmented";
import { Group, Row } from "./Group";

/** A labelled thumbnail in a picker row; the chosen one is ringed. */
function Pick({
  label,
  on,
  onClick,
  children,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-pressed={on} className="flex flex-col items-center gap-1 text-xs" onClick={onClick}>
      <span
        className={`relative h-[46px] w-[70px] overflow-hidden rounded-[10px] shadow-[0_0_0_0.5px_rgb(0_0_0/0.2)] ${on ? "ring-[3px] ring-accent" : ""}`}
      >
        {children}
      </span>
      <span className={on ? "font-semibold" : "text-muted"}>{label}</span>
    </button>
  );
}

/** A tiny desktop: wallpaper, a window and the Dock. */
function MiniDesktop({ dark, clip }: { dark: boolean; clip?: string }) {
  const wallpaper = useSettings((s) => WALLPAPERS[s.wallpaper] ?? WALLPAPERS[0]);
  return (
    <span
      className="absolute inset-0"
      style={{ background: dark ? wallpaper?.dark : wallpaper?.light, clipPath: clip }}
    >
      <span className={`absolute top-2 left-3 h-6 w-11 rounded-[4px] shadow ${dark ? "bg-zinc-800" : "bg-white"}`}>
        <span className="absolute top-1 left-1 h-[3px] w-3 rounded-full bg-accent" />
      </span>
      <span
        className={`absolute bottom-1 left-1/2 h-1.5 w-9 -translate-x-1/2 rounded-full ${dark ? "bg-white/25" : "bg-white/70"}`}
      />
    </span>
  );
}

/** Colour swatches; `auto` adds a first choice that stands for "follow the default". */
function Swatches({
  label,
  value,
  auto,
  onChange,
}: {
  label: string;
  value: string;
  auto?: string;
  onChange: (color: string) => void;
}) {
  return (
    <span className="flex items-center gap-1.5">
      {(auto ? ["", ...ACCENTS] : ACCENTS).map((color) => (
        <button
          key={color}
          type="button"
          title={color ? undefined : auto}
          aria-label={`${label} ${color || auto}`}
          aria-pressed={value === color}
          className="grid size-[18px] place-items-center rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.2)]"
          style={{
            background: color || "conic-gradient(#ff5257, #ffc600, #62ba46, #007aff, #a550a7, #ff5257)",
          }}
          onClick={() => onChange(color)}
        >
          {value === color && <span className="size-1.5 rounded-full bg-white shadow" />}
        </button>
      ))}
    </span>
  );
}

const ICON_STYLES: Record<IconStyle, string> = { default: "Default", dark: "Dark", clear: "Clear", tinted: "Tinted" };
const PREVIEW_APPS = ["messages", "photos", "calendar", "music", "notes", "settings"];

export function AppearancePane() {
  const s = useSettings();
  const { set } = s;
  const shades: { value: IconShade; label: string }[] =
    s.iconStyle === "dark"
      ? [
          { value: "auto", label: "Auto" },
          { value: "dark", label: "Always" },
        ]
      : [
          { value: "auto", label: "Auto" },
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
        ];
  return (
    <div className="flex flex-col gap-5">
      <Group>
        <Row label="Appearance">
          {(["auto", "light", "dark"] as Appearance[]).map((mode) => (
            <Pick
              key={mode}
              label={mode === "auto" ? "Auto" : mode === "light" ? "Light" : "Dark"}
              on={s.appearance === mode}
              onClick={() => set({ appearance: mode })}
            >
              <MiniDesktop dark={mode === "dark"} />
              {mode === "auto" && <MiniDesktop dark clip="inset(0 0 0 50%)" />}
            </Pick>
          ))}
        </Row>
        <Row label="Liquid Glass" detail="Choose a clearer look, or a tinted one that adds contrast.">
          {(["clear", "tinted"] as GlassLook[]).map((look) => (
            <Pick
              key={look}
              label={look === "clear" ? "Clear" : "Tinted"}
              on={s.glass === look}
              onClick={() => set({ glass: look })}
            >
              <MiniDesktop dark={false} />
              <span
                className="absolute inset-x-2 top-3 bottom-3 rounded-full shadow-[inset_0_0_0_0.5px_rgb(255_255_255/0.9),0_2px_6px_rgb(0_0_0/0.2)] backdrop-blur-[1.5px]"
                style={{ background: look === "clear" ? "rgb(255 255 255 / 0.2)" : "rgb(248 248 251 / 0.82)" }}
              />
            </Pick>
          ))}
        </Row>
      </Group>
      <Group title="Theme">
        <Row label="Color">
          <Swatches label="Accent" value={s.accent} onChange={(accent) => set({ accent })} />
        </Row>
        <Row label="Text highlight color">
          <Swatches
            label="Highlight"
            auto="Automatic"
            value={s.highlight}
            onChange={(highlight) => set({ highlight })}
          />
        </Row>
      </Group>
      <Group title="Icon & widget style">
        <div className="flex justify-center gap-2.5 px-3 pt-4 pb-3">
          {PREVIEW_APPS.map((id) => (
            <span key={id} className="size-12">
              <AppIcon app={getApp(id)} />
            </span>
          ))}
        </div>
        <Row label="Style">
          <Segmented
            value={s.iconStyle}
            options={(Object.keys(ICON_STYLES) as IconStyle[]).map((value) => ({ value, label: ICON_STYLES[value] }))}
            onChange={(iconStyle) => set({ iconStyle, iconShade: iconStyle === "dark" ? "dark" : "auto" })}
          />
        </Row>
        {s.iconStyle !== "default" && (
          <Row label="Show">
            <Segmented value={s.iconShade} options={shades} onChange={(iconShade) => set({ iconShade })} />
          </Row>
        )}
        {s.iconStyle === "tinted" ? (
          <Row label="Icon, widget & folder color">
            <Swatches
              label="Icon color"
              auto="Theme color"
              value={s.iconTint}
              onChange={(iconTint) => set({ iconTint })}
            />
          </Row>
        ) : (
          <Row label="Folder color">
            <Swatches
              label="Folder color"
              auto="Automatic"
              value={s.folderColor}
              onChange={(folderColor) => set({ folderColor })}
            />
          </Row>
        )}
      </Group>
      <Group title="Windows">
        <Row label="Sidebar icon size">
          <Segmented<SidebarSize>
            value={s.sidebarSize}
            options={[
              { value: "small", label: "Small" },
              { value: "medium", label: "Medium" },
              { value: "large", label: "Large" },
            ]}
            onChange={(sidebarSize) => set({ sidebarSize })}
          />
        </Row>
        <Row label="Tint window background with wallpaper color">
          <input
            type="checkbox"
            className="switch"
            aria-label="Tint window background with wallpaper color"
            checked={s.tintWindows}
            onChange={(e) => set({ tintWindows: e.target.checked })}
          />
        </Row>
        <Row label="Show scroll bars">
          <select
            aria-label="Show scroll bars"
            className="popup"
            value={s.scrollBars}
            onChange={(e) => set({ scrollBars: e.target.value as typeof s.scrollBars })}
          >
            <option value="scrolling">When scrolling</option>
            <option value="always">Always</option>
          </select>
        </Row>
      </Group>
    </div>
  );
}

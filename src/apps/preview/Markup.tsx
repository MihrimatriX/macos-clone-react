import { ArrowUpRight, Circle, Minus, Pencil, Square, Type, Undo2 } from "lucide-react";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { type FsNode, fileUrl } from "../../os/fs";

/** Preview's Markup toolbar: sketch, shapes and text drawn over an image, then saved into the file. */
export type Tool = "pen" | "line" | "arrow" | "rect" | "oval" | "text";

interface Base {
  color: string;
  /** Stroke width in image pixels, so marks keep their look at any zoom. */
  width: number;
}
export type Shape =
  | (Base & { kind: "pen"; points: [number, number][] })
  | (Base & { kind: "line" | "arrow" | "rect" | "oval"; x1: number; y1: number; x2: number; y2: number })
  | (Base & { kind: "text"; x: number; y: number; text: string });

const COLORS = ["#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#007aff", "#af52de", "#000000", "#ffffff"];
const TOOLS: [Tool, string, ReactNode][] = [
  ["pen", "Sketch", <Pencil key="pen" size={15} />],
  ["line", "Line", <Minus key="line" size={15} />],
  ["arrow", "Arrow", <ArrowUpRight key="arrow" size={15} />],
  ["rect", "Rectangle", <Square key="rect" size={15} />],
  ["oval", "Oval", <Circle key="oval" size={15} />],
  ["text", "Text", <Type key="text" size={15} />],
];

/**
 * Size of the image in its own pixels. An SVG with only a viewBox has no intrinsic size in the browser,
 * so the viewBox gives it one.
 */
export function intrinsicSize(node: FsNode, img: HTMLImageElement) {
  if (img.naturalWidth && img.naturalHeight) return { w: img.naturalWidth, h: img.naturalHeight };
  const box = /viewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(node.content);
  return box ? { w: Number(box[1]), h: Number(box[2]) } : { w: 800, h: 600 };
}

interface LayerProps {
  /** The image's own pixel size, and the width it is shown at. */
  size: { w: number; h: number };
  shownWidth: number;
  active: boolean;
  shapes: Shape[];
  tool: Tool;
  color: string;
  weight: number;
  onAdd: (shape: Shape) => void;
  onChange: (index: number, shape: Shape) => void;
}

/** The drawing surface laid exactly over the image, in the image's own pixel coordinates. */
export function MarkupLayer({ size, shownWidth, active, shapes, tool, color, weight, onAdd, onChange }: LayerProps) {
  const svg = useRef<SVGSVGElement>(null);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [editing, setEditing] = useState<{ index: number; left: number; top: number } | null>(null);
  // One screen pixel in image pixels, so a 4 px pen looks 4 px wide whatever the image's resolution.
  const scale = shownWidth ? size.w / shownWidth : 1;

  /** Pointer position in image pixels; the screen matrix also undoes Preview's zoom and rotation. */
  const point = (e: PointerEvent): [number, number] => {
    const matrix = svg.current?.getScreenCTM();
    if (!svg.current || !matrix) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return [Math.round(p.x), Math.round(p.y)];
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!active || e.button !== 0) return;
    const [x, y] = point(e);
    const width = weight * scale;
    if (tool === "text") {
      e.preventDefault();
      const box = e.currentTarget.parentElement?.getBoundingClientRect();
      onAdd({ kind: "text", x, y, text: "", color, width: Math.max(width, 3 * scale) });
      setEditing({ index: shapes.length, left: e.clientX - (box?.left ?? 0), top: e.clientY - (box?.top ?? 0) });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraft(
      tool === "pen"
        ? { kind: "pen", points: [[x, y]], color, width }
        : { kind: tool, x1: x, y1: y, x2: x, y2: y, color, width },
    );
  };
  const move = (e: PointerEvent) => {
    if (!draft) return;
    const [x, y] = point(e);
    if (draft.kind === "pen") setDraft({ ...draft, points: [...draft.points, [x, y]] });
    else if (draft.kind !== "text") {
      // Shift keeps lines at 45° steps and makes squares and circles, as in Preview.
      let [x2, y2] = [x, y];
      if (e.shiftKey && (draft.kind === "rect" || draft.kind === "oval")) {
        const side = Math.max(Math.abs(x - draft.x1), Math.abs(y - draft.y1));
        x2 = draft.x1 + Math.sign(x - draft.x1) * side;
        y2 = draft.y1 + Math.sign(y - draft.y1) * side;
      } else if (e.shiftKey) {
        const angle = Math.round(Math.atan2(y - draft.y1, x - draft.x1) / (Math.PI / 4)) * (Math.PI / 4);
        const length = Math.hypot(x - draft.x1, y - draft.y1);
        x2 = Math.round(draft.x1 + length * Math.cos(angle));
        y2 = Math.round(draft.y1 + length * Math.sin(angle));
      }
      setDraft({ ...draft, x2, y2 });
    }
  };
  const up = () => {
    if (!draft) return;
    const tiny =
      draft.kind === "pen"
        ? draft.points.length < 2
        : draft.kind !== "text" && draft.x1 === draft.x2 && draft.y1 === draft.y2;
    if (!tiny) onAdd(draft);
    setDraft(null);
  };

  const edited = editing ? shapes[editing.index] : undefined;
  const finishText = () => {
    if (edited?.kind === "text" && !edited.text.trim()) onChange(editing?.index ?? 0, { ...edited, text: " " });
    setEditing(null);
  };

  return (
    <>
      <svg
        ref={svg}
        role="img"
        aria-label="Markup"
        viewBox={`0 0 ${size.w} ${size.h}`}
        className={`absolute inset-0 size-full touch-none ${active ? (tool === "text" ? "cursor-text" : "cursor-crosshair") : "pointer-events-none"}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
      >
        {/* The same markup the saved file gets, so what is drawn is what is saved. Text is escaped. */}
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: generated from shape data, never from user HTML */}
        <g dangerouslySetInnerHTML={{ __html: [...shapes, ...(draft ? [draft] : [])].map(shapeMarkup).join("") }} />
      </svg>
      {editing && edited?.kind === "text" && (
        <input
          // biome-ignore lint/a11y/noAutofocus: the text box appears where the user clicked, ready to type
          autoFocus
          aria-label="Text"
          className="absolute min-w-24 rounded-[3px] border border-accent bg-white/80 px-1 text-black text-sm outline-none"
          style={{ left: editing.left, top: editing.top, color: edited.color }}
          value={edited.text}
          onChange={(e) => onChange(editing.index, { ...edited, text: e.target.value })}
          onBlur={finishText}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") finishText();
          }}
        />
      )}
    </>
  );
}

interface BarProps {
  tool: Tool;
  color: string;
  weight: number;
  canUndo: boolean;
  onTool: (tool: Tool) => void;
  onColor: (color: string) => void;
  onWeight: (weight: number) => void;
  onUndo: () => void;
  onDone: () => void;
}

export function MarkupBar({ tool, color, weight, canUndo, onTool, onColor, onWeight, onUndo, onDone }: BarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Markup"
      className="flex h-10 shrink-0 items-center gap-1 border-line border-b bg-[var(--window-solid)] px-3"
    >
      {TOOLS.map(([id, label, icon]) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          aria-pressed={tool === id}
          title={label}
          className={`grid size-7 place-items-center rounded-[6px] ${tool === id ? "bg-selected text-accent" : "hover:bg-hover"}`}
          onClick={() => onTool(id)}
        >
          {icon}
        </button>
      ))}
      <span className="mx-1.5 h-5 w-px bg-line" />
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Color ${c}`}
          aria-pressed={color === c}
          className={`size-[18px] rounded-full border border-black/15 ${color === c ? "ring-2 ring-accent ring-offset-1 ring-offset-[var(--window-solid)]" : ""}`}
          style={{ background: c }}
          onClick={() => onColor(c)}
        />
      ))}
      <span className="mx-1.5 h-5 w-px bg-line" />
      {[2, 4, 8].map((w) => (
        <button
          key={w}
          type="button"
          aria-label={`Line width ${w}`}
          aria-pressed={weight === w}
          className={`grid size-7 place-items-center rounded-[6px] ${weight === w ? "bg-selected" : "hover:bg-hover"}`}
          onClick={() => onWeight(w)}
        >
          <span className="w-4 rounded-full bg-current" style={{ height: w / 1.5 + 1 }} />
        </button>
      ))}
      <span className="flex-1" />
      <button
        type="button"
        aria-label="Undo"
        disabled={!canUndo}
        className="grid size-7 place-items-center rounded-[6px] hover:bg-hover disabled:opacity-40"
        onClick={onUndo}
      >
        <Undo2 size={15} />
      </button>
      <button type="button" className="btn btn-primary ml-1 h-6 px-3 text-[12px]" onClick={onDone}>
        Done
      </button>
    </div>
  );
}

const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function shapeMarkup(shape: Shape): string {
  const stroke = `stroke="${shape.color}" stroke-width="${shape.width}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  switch (shape.kind) {
    case "pen":
      return `<polyline points="${shape.points.map((p) => p.join(",")).join(" ")}" ${stroke}/>`;
    case "line":
      return `<line x1="${shape.x1}" y1="${shape.y1}" x2="${shape.x2}" y2="${shape.y2}" ${stroke}/>`;
    case "arrow": {
      const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
      const head = shape.width * 4;
      const wing = (a: number) => `${shape.x2 - head * Math.cos(angle + a)},${shape.y2 - head * Math.sin(angle + a)}`;
      return `<line x1="${shape.x1}" y1="${shape.y1}" x2="${shape.x2}" y2="${shape.y2}" ${stroke}/><polygon points="${shape.x2},${shape.y2} ${wing(0.45)} ${wing(-0.45)}" fill="${shape.color}"/>`;
    }
    case "rect":
      return `<rect x="${Math.min(shape.x1, shape.x2)}" y="${Math.min(shape.y1, shape.y2)}" width="${Math.abs(shape.x2 - shape.x1)}" height="${Math.abs(shape.y2 - shape.y1)}" ${stroke}/>`;
    case "oval":
      return `<ellipse cx="${(shape.x1 + shape.x2) / 2}" cy="${(shape.y1 + shape.y2) / 2}" rx="${Math.abs(shape.x2 - shape.x1) / 2}" ry="${Math.abs(shape.y2 - shape.y1) / 2}" ${stroke}/>`;
    case "text":
      return `<text x="${shape.x}" y="${shape.y}" fill="${shape.color}" font-size="${shape.width * 6}" font-family="Helvetica, Arial, sans-serif" dominant-baseline="hanging">${escapeXml(shape.text)}</text>`;
  }
}

/** An SVG holding the original image with the marks on top, in the image's pixel size. */
export function markupSvg(src: string, w: number, h: number, shapes: Shape[]) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image href="${escapeXml(src)}" width="${w}" height="${h}"/>${shapes.map(shapeMarkup).join("")}</svg>`;
}

/** The file's new content: SVG files stay editable SVG text; bitmaps are redrawn into a PNG or JPEG data URL. */
export async function flatten(node: FsNode, { w, h }: { w: number; h: number }, shapes: Shape[]) {
  const svg = markupSvg(fileUrl(node), w, h, shapes);
  if (node.mime === "image/svg+xml" && !node.content.startsWith("data:")) return svg;
  const drawn = new Image();
  drawn.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await drawn.decode();
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")?.drawImage(drawn, 0, 0);
  return canvas.toDataURL(node.mime === "image/jpeg" ? "image/jpeg" : "image/png", 0.92);
}

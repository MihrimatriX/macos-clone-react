/**
 * Rich text documents are stored as HTML. Before it goes back into the page it is cleaned: no scripts,
 * frames or styles blocks, no event-handler attributes and no javascript: links.
 */
const BANNED = "script, style, iframe, object, embed, link, meta, base, form";

export function sanitizeHtml(html: string) {
  if (typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const el of doc.body.querySelectorAll(BANNED)) el.remove();
  for (const el of doc.body.querySelectorAll("*")) {
    for (const attr of [...el.attributes]) {
      const value = attr.value.trim().toLowerCase();
      if (
        attr.name.startsWith("on") ||
        (["href", "src", "xlink:href"].includes(attr.name) && value.startsWith("javascript:"))
      )
        el.removeAttribute(attr.name);
    }
  }
  return doc.body.innerHTML;
}

/** Plain text of an HTML fragment, with block elements on their own lines. */
export function htmlToText(html: string) {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html.replace(/<(br|\/p|\/div|\/li|\/h\d)>/gi, "\n$&"), "text/html");
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n");
}

/** Rich documents: TextEdit's .rtf (stored as HTML here) and .html files whose content is markup. */
export const isRichDoc = (mime: string, content: string) =>
  (mime === "text/rtf" || mime === "text/html") && (content === "" || content.trimStart().startsWith("<"));

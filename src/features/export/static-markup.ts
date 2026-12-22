import type { PackageFile } from "@/features/export/package-files";

const xhtml = "http://www.w3.org/1999/xhtml";
const jsxAttributes: Record<string, string> = {
  className: "class",
  htmlFor: "for",
};

// JSX that is plain markup reads as XML. Expressions, components and
// fragments need the code to run, so those files have no static form.
const jsxMarkup = (text: string) => {
  const source = text.trim();
  if (!source.startsWith("<") || source.includes("{")) {
    return null;
  }
  const { body } = new DOMParser().parseFromString(
    `<html xmlns="${xhtml}"><body>${source}</body></html>`,
    "application/xhtml+xml"
  );
  const elements = [...(body?.querySelectorAll("*") ?? [])];
  if (
    elements.length === 0 ||
    elements.some(
      ({ localName }) =>
        localName === "parsererror" || localName !== localName.toLowerCase()
    )
  ) {
    return null;
  }
  for (const element of elements) {
    for (const [name, attribute] of Object.entries(jsxAttributes)) {
      const value = element.getAttribute(name);
      if (value !== null) {
        element.removeAttribute(name);
        element.setAttribute(attribute, value);
      }
    }
  }
  return body.innerHTML;
};

// The markup a code file draws without running it, or null.
export const staticMarkup = ({ text, extension }: PackageFile) => {
  if (text === undefined) {
    return null;
  }
  if (["html", "htm"].includes(extension)) {
    return text;
  }
  return ["jsx", "tsx"].includes(extension) ? jsxMarkup(text) : null;
};

// A page for a fully sandboxed frame: no scripts, no requests except the app
// font, and only the Item's own CSS on top of the app's text style.
export const staticMarkupPage = (markup: string, css: string) => {
  const theme = getComputedStyle(document.documentElement);
  const font = new URL("/fonts/google-sans-code.woff2", window.location.origin);
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src ${font.href}"><style>
@font-face { font-family: "Google Sans Code"; src: url("${font.href}"); font-weight: 300 800; }
:root { color-scheme: dark; background: ${theme.getPropertyValue("--card")}; color: ${theme.getPropertyValue("--foreground")}; font: 400 15px/24px "Google Sans Code", system-ui; font-variation-settings: "MONO" 0; -webkit-font-smoothing: antialiased; }
body { margin: 0; min-height: 100vh; display: grid; place-content: center; }
</style><style>${css.replaceAll(/<\/style/giu, "")}</style>${markup}`;
};

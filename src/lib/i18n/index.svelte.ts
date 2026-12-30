import { LOCALES, resolveLocale, translateText, type LocaleId, type LocaleInfo } from "./translate";

export { LOCALES, resolveLocale, translateText, type LocaleId, type LocaleInfo };

const STORAGE_KEY = "ferrite-lang";

function initialLocale(): LocaleId {
  try {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (saved && LOCALES.some((l) => l.id === saved)) return saved as LocaleId;
  } catch {
    /* ignore */
  }
  if (typeof navigator !== "undefined") {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const l of langs) {
      const id = resolveLocale(l);
      if (id !== "en") return id;
    }
  }
  return "en";
}

class I18n {
  locale = $state<LocaleId>(initialLocale());

  get info(): LocaleInfo {
    return LOCALES.find((l) => l.id === this.locale) ?? LOCALES[0];
  }

  set(id: LocaleId) {
    if (!LOCALES.some((l) => l.id === id)) return;
    this.locale = id;
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = id;
    }
  }

  t(text: string): string {
    return translateText(text, this.locale);
  }
}

export const i18n = new I18n();

// --- Reactive DOM translator (keeps upstream Svelte files merge-clean while translating all pages live) ---

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "CODE", "PRE", "KBD", "SVG", "CANVAS"]);
const ATTRS = ["placeholder", "title", "aria-label"] as const;

const origText = new WeakMap<Text, string>();
const lastText = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, Map<string, string>>();
const lastAttr = new WeakMap<Element, Map<string, string>>();
const autoOptionValue = new WeakSet<HTMLOptionElement>();

function isSkipped(node: Node | null): boolean {
  let cur: Node | null = node;
  while (cur && cur.nodeType !== 9) {
    if (cur.nodeType === 1) {
      const el = cur as Element;
      if (SKIP_TAGS.has(el.tagName)) return true;
      if (el.hasAttribute("data-no-i18n")) return true;
      if (el.classList.contains("term") || el.classList.contains("terminal") || el.classList.contains("notices")) return true;
    }
    cur = cur.parentNode;
  }
  return false;
}

function applyTextNode(node: Text, locale: LocaleId) {
  if (isSkipped(node.parentNode)) return;
  const cur = node.nodeValue ?? "";
  if (!origText.has(node) || cur !== lastText.get(node)) {
    origText.set(node, cur);
  }
  const src = origText.get(node) ?? cur;
  // Preserve original English value on <option> elements that omit an explicit `value` attribute,
  // so translating the visible label never changes the submitted option value.
  const parent = node.parentElement;
  if (parent && parent.tagName === "OPTION") {
    const opt = parent as HTMLOptionElement;
    if (!opt.hasAttribute("value") || autoOptionValue.has(opt)) {
      if (opt.getAttribute("value") !== src) opt.setAttribute("value", src);
      autoOptionValue.add(opt);
    }
  }
  const out = translateText(src, locale);
  lastText.set(node, out);
  if (cur !== out) node.nodeValue = out;
}

function applyElementAttrs(el: Element, locale: LocaleId) {
  if (isSkipped(el)) return;
  let oMap = origAttr.get(el);
  let lMap = lastAttr.get(el);
  for (const attr of ATTRS) {
    const cur = el.getAttribute(attr);
    if (cur === null) continue;
    if (!oMap) {
      oMap = new Map();
      origAttr.set(el, oMap);
    }
    if (!lMap) {
      lMap = new Map();
      lastAttr.set(el, lMap);
    }
    if (!oMap.has(attr) || cur !== lMap.get(attr)) {
      oMap.set(attr, cur);
    }
    const src = oMap.get(attr) ?? cur;
    const out = translateText(src, locale);
    lMap.set(attr, out);
    if (cur !== out) el.setAttribute(attr, out);
  }
}

export function translateSubtree(root: Node, locale: LocaleId) {
  if (typeof document === "undefined") return;
  if (root.nodeType === 3) {
    applyTextNode(root as Text, locale);
    return;
  }
  if (root.nodeType === 1) {
    if (isSkipped(root)) return;
    applyElementAttrs(root as Element, locale);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let n: Node | null = walker.nextNode();
  while (n) {
    if (n.nodeType === 3) applyTextNode(n as Text, locale);
    else if (n.nodeType === 1) applyElementAttrs(n as Element, locale);
    n = walker.nextNode();
  }
}

/** Installs a single MutationObserver on `root` and returns a teardown callback. */
export function installDomTranslator(root: Node): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {};
  document.documentElement.lang = i18n.locale;
  translateSubtree(root, i18n.locale);
  const obs = new MutationObserver((records) => {
    const loc = i18n.locale;
    for (const r of records) {
      if (r.type === "characterData" && r.target.nodeType === 3) {
        applyTextNode(r.target as Text, loc);
      } else if (r.type === "attributes" && r.target.nodeType === 1) {
        applyElementAttrs(r.target as Element, loc);
      } else if (r.type === "childList") {
        for (const added of r.addedNodes) translateSubtree(added, loc);
      }
    }
  });
  obs.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRS],
  });
  return () => obs.disconnect();
}

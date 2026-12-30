import { de } from "./de.ts";
import { es } from "./es.ts";
import { fr } from "./fr.ts";
import { ja } from "./ja.ts";
import { ru } from "./ru.ts";
import { LOCALES, type Bundle, type LocaleId, type LocaleInfo } from "./types.ts";
import { zhCN } from "./zh-CN.ts";
import { zhTW } from "./zh-TW.ts";

export { LOCALES, type Bundle, type LocaleId, type LocaleInfo };

export const BUNDLES: Partial<Record<LocaleId, Bundle>> = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  ja,
  de,
  fr,
  es,
  ru,
};

/** Maps a BCP-47 tag (e.g. `zh-Hans-CN`, `zh-HK`, `ja-JP`, `de`) to a supported locale. */
export function resolveLocale(tag: string | null | undefined): LocaleId {
  if (!tag) return "en";
  const norm = tag.trim().toLowerCase().replace(/_/g, "-");
  if (norm === "zh-tw" || norm === "zh-hk" || norm === "zh-mo" || norm.includes("hant")) return "zh-TW";
  if (norm.startsWith("zh")) return "zh-CN";
  if (norm.startsWith("ja")) return "ja";
  if (norm.startsWith("de")) return "de";
  if (norm.startsWith("fr")) return "fr";
  if (norm.startsWith("es")) return "es";
  if (norm.startsWith("ru")) return "ru";
  return "en";
}

/** Translates a single UI string from English into `locale`, preserving leading/trailing whitespace. */
export function translateText(raw: string, locale: LocaleId): string {
  if (locale === "en" || !raw) return raw;
  const bundle = BUNDLES[locale];
  if (!bundle) return raw;
  const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!m) return raw;
  const [, lead, core, trail] = m;
  if (!core) return raw;
  const norm = core.replace(/\s+/g, " ");
  const direct = bundle.strings[core] ?? bundle.strings[norm];
  if (direct !== undefined) return lead + direct + trail;
  if (bundle.patterns) {
    for (const [re, fn] of bundle.patterns) {
      const hit = norm.match(re);
      if (hit) return lead + fn(...hit) + trail;
    }
  }
  return raw;
}

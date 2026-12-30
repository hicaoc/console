export type LocaleId = "en" | "zh-CN" | "zh-TW" | "ja" | "de" | "fr" | "es" | "ru";

export type LocaleInfo = {
  id: LocaleId;
  /** Native language name (autonym), never translated. */
  name: string;
  /** Short badge shown on the toolbar button. */
  short: string;
};

export type PatternRule = [RegExp, (...groups: string[]) => string];

export type Bundle = {
  strings: Record<string, string>;
  patterns?: PatternRule[];
};

export const LOCALES: readonly LocaleInfo[] = [
  { id: "en", name: "English", short: "EN" },
  { id: "zh-CN", name: "简体中文", short: "简中" },
  { id: "zh-TW", name: "繁體中文", short: "繁中" },
  { id: "ja", name: "日本語", short: "日" },
  { id: "de", name: "Deutsch", short: "DE" },
  { id: "fr", name: "Français", short: "FR" },
  { id: "es", name: "Español", short: "ES" },
  { id: "ru", name: "Русский", short: "RU" },
];

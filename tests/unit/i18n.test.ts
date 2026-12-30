import assert from "node:assert/strict";
import test from "node:test";
import { LOCALES, resolveLocale, translateText } from "../../src/lib/i18n/translate.ts";

test("resolveLocale maps common browser BCP-47 tags", () => {
  assert.equal(resolveLocale("zh-CN"), "zh-CN");
  assert.equal(resolveLocale("zh-Hans-SG"), "zh-CN");
  assert.equal(resolveLocale("zh-TW"), "zh-TW");
  assert.equal(resolveLocale("zh-HK"), "zh-TW");
  assert.equal(resolveLocale("zh-Hant"), "zh-TW");
  assert.equal(resolveLocale("ja-JP"), "ja");
  assert.equal(resolveLocale("de-DE"), "de");
  assert.equal(resolveLocale("fr-FR"), "fr");
  assert.equal(resolveLocale("es-MX"), "es");
  assert.equal(resolveLocale("ru-RU"), "ru");
  assert.equal(resolveLocale("en-US"), "en");
  assert.equal(resolveLocale(""), "en");
});

test("every non-English locale translates core navigation and OTA status", () => {
  for (const loc of LOCALES) {
    if (loc.id === "en") {
      assert.equal(translateText("Live View", "en"), "Live View");
      continue;
    }
    assert.notEqual(translateText("Live View", loc.id), "Live View", loc.id);
    assert.notEqual(translateText("Channels & Zones", loc.id), "Channels & Zones", loc.id);
    assert.notEqual(translateText("Connect with Bluetooth", loc.id), "Connect with Bluetooth", loc.id);
    assert.notEqual(
      translateText("Sending sector 12/149 (596 KB, 0.7 KB/s @ 115200)…", loc.id),
      "Sending sector 12/149 (596 KB, 0.7 KB/s @ 115200)…",
      loc.id,
    );
  }
});

test("translateText preserves whitespace and leaves callsigns/unknown data untouched", () => {
  assert.equal(translateText("  Live View \n", "zh-CN"), "  实时画面 \n");
  assert.equal(translateText("Sending sector 10/149 (596 KB, 0.8 KB/s @ 115200)…", "zh-CN"), "正在发送扇区 10/149（596 KB, 0.8 KB/s @ 115200）…");
  assert.equal(translateText("42% · 120 s left", "zh-CN"), "42% · 剩余约 120 秒");
  assert.equal(translateText("BH4RPN", "zh-CN"), "BH4RPN");
  assert.equal(translateText("江苏中继", "de"), "江苏中继");
});

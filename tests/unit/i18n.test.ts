import assert from "node:assert/strict";
import test from "node:test";
import { LOCALES, resolveLocale, translateText } from "../../src/lib/i18n/translate.ts";

test("resolveLocale maps common browser BCP-47 tags", () => {
  assert.equal(resolveLocale("zh-CN"), "zh-CN");
  assert.equal(resolveLocale("zh-Hans"), "zh-CN");
  assert.equal(resolveLocale("zh-TW"), "zh-TW");
  assert.equal(resolveLocale("zh-HK"), "zh-TW");
  assert.equal(resolveLocale("zh-Hant-SG"), "zh-TW");
  assert.equal(resolveLocale("ja-JP"), "ja");
  assert.equal(resolveLocale("de-DE"), "de");
  assert.equal(resolveLocale("fr-CA"), "fr");
  assert.equal(resolveLocale("es-MX"), "es");
  assert.equal(resolveLocale("ru-RU"), "ru");
  assert.equal(resolveLocale("en-US"), "en");
  assert.equal(resolveLocale("pt-BR"), "en");
  assert.equal(resolveLocale(undefined), "en");
});

test("every non-English locale translates core navigation, settings, and OTA status", () => {
  for (const loc of LOCALES) {
    if (loc.id === "en") continue;
    assert.notEqual(translateText("Live View", loc.id), "Live View", loc.id);
    assert.notEqual(translateText("Channels & Zones", loc.id), "Channels & Zones", loc.id);
    assert.notEqual(translateText("Update Ferrite", loc.id), "Update Ferrite", loc.id);
    assert.notEqual(translateText("Display, sound, power", loc.id), "Display, sound, power", loc.id);
    assert.notEqual(translateText("Low", loc.id), "Low", loc.id);
    assert.notEqual(translateText("Off", loc.id), "Off", loc.id);
    assert.notEqual(translateText("Sort by number", loc.id), "Sort by number", loc.id);
    assert.notEqual(
      translateText("Sending sector 12/149 (596 KB, 0.7 KB/s @ 115200)…", loc.id),
      "Sending sector 12/149 (596 KB, 0.7 KB/s @ 115200)…",
      loc.id,
    );
  }
});

test("zh-CN and zh-TW translate Radio Settings, Channels, and dynamic patterns thoroughly", () => {
  assert.equal(translateText("Watch and scan", "zh-CN"), "守候与扫描");
  assert.equal(translateText("Watch and scan", "zh-TW"), "守候與掃描");
  assert.equal(translateText("Boot screen", "zh-CN"), "开机画面");
  assert.equal(translateText("Boot screen", "zh-TW"), "開機畫面");
  assert.equal(translateText("Every 5 min", "zh-CN"), "每 5 分钟");
  assert.equal(translateText("Every 5 min", "zh-TW"), "每 5 分鐘");
  assert.equal(translateText("Level 1", "zh-CN"), "等级 1");
  assert.equal(translateText("Write to radio (3 changes)", "zh-CN"), "写入电台 (3 项变更)");
  assert.equal(translateText("Channels & Zones", "zh-CN"), "信道与分区");
  assert.equal(translateText("Channels & Zones", "zh-TW"), "頻道與分區");
  assert.equal(translateText("Radio Settings", "zh-CN"), "电台设置");
  assert.equal(translateText("Radio Settings", "zh-TW"), "電台設定");
});

test("translateText preserves whitespace and leaves callsigns/unknown data untouched", () => {
  assert.equal(translateText("  Channels & Zones  ", "zh-CN"), "  信道与分区  ");
  assert.equal(translateText("BH4RPN-7", "zh-CN"), "BH4RPN-7");
  assert.equal(translateText("145.49500", "ja"), "145.49500");
  assert.equal(translateText("Live View", "en"), "Live View");
});

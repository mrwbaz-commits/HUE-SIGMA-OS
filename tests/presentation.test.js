import test from "node:test";
import assert from "node:assert/strict";
import { createI18n } from "../src/core/i18n.js";
import { ThemeEngine } from "../src/core/theme.js";

test("translation service uses only provided catalogs and requires interpolation values", () => {
  const i18n = createI18n({
    defaultLocale: "en",
    locale: "fr",
    catalogs: {
      en: { welcome: "Welcome, {name}", signOut: "Sign out" },
      fr: { welcome: "Bienvenue, {name}" },
    },
  });
  assert.equal(i18n.t("welcome", { name: "Ada" }), "Bienvenue, Ada");
  assert.equal(i18n.t("signOut"), "Sign out");
  assert.throws(() => i18n.t("welcome"), /requires value/);
  assert.throws(() => i18n.setLocale("xx"), /not available/);
});

test("theme engine applies registered tokens and removes tokens from prior theme", () => {
  const values = new Map();
  const root = {
    dataset: {},
    style: {
      setProperty: (name, value) => values.set(name, value),
      removeProperty: (name) => values.delete(name),
    },
  };
  const themes = new ThemeEngine({
    root,
    themes: {
      midnight: { "--surface": "#111522", "--text": "#f0f2f8" },
      paper: { "--surface": "#ffffff" },
    },
  });
  assert.equal(themes.apply("midnight"), "midnight");
  assert.equal(values.get("--text"), "#f0f2f8");
  themes.apply("paper");
  assert.equal(root.dataset.theme, "paper");
  assert.equal(values.has("--text"), false);
  assert.throws(() => themes.apply("missing"), /not registered/);
});

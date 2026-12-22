const themeNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const tokenPattern = /^--[a-z][a-z0-9-]*$/;

export class ThemeEngine {
  constructor({ themes, root = document.documentElement } = {}) {
    if (!themes || typeof themes !== "object" || Array.isArray(themes)) {
      throw new TypeError("Theme definitions are required.");
    }
    this.root = root;
    this.themes = new Map();
    this.activeTokens = new Set();

    for (const [name, tokens] of Object.entries(themes)) {
      this.register(name, tokens);
    }
  }

  register(name, tokens) {
    if (!themeNamePattern.test(name) || !tokens || typeof tokens !== "object" || Array.isArray(tokens)) {
      throw new TypeError("A theme must have a valid name and token map.");
    }
    const entries = Object.entries(tokens);
    if (entries.length === 0 || entries.some(([token, value]) => (
      !tokenPattern.test(token) || typeof value !== "string" || value.trim().length === 0
    ))) {
      throw new TypeError(`Theme "${name}" contains invalid design tokens.`);
    }
    this.themes.set(name, Object.freeze(Object.fromEntries(entries)));
    return this;
  }

  apply(name) {
    const tokens = this.themes.get(name);
    if (!tokens) {
      throw new RangeError(`Theme "${name}" is not registered.`);
    }
    for (const token of this.activeTokens) {
      this.root.style.removeProperty(token);
    }
    for (const [token, value] of Object.entries(tokens)) {
      this.root.style.setProperty(token, value);
    }
    this.activeTokens = new Set(Object.keys(tokens));
    this.root.dataset.theme = name;
    return name;
  }
}

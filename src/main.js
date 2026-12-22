import { loadCatalog } from "./core/catalog.js";
import { config } from "./core/config.js";
import { hasPermission } from "./core/permissions.js";
import { SupabaseClient } from "./core/supabase.js";
import { ThemeEngine } from "./core/theme.js";
import {
  calculateLandedCost,
  calculateUnitCost,
  escapeWorkspaceHtml,
  fetchPubChemCompound,
  formatSrtAsVtt,
  formatUsd,
  inspectSvg,
  renderMoleculeSvg,
} from "./core/workspaces.js";
import { renderModuleWorkspace } from "./modules/workspaces.js";

const root = document.querySelector("#app");
const client = new SupabaseClient({
  url: config.supabaseUrl,
  anonKey: config.supabaseAnonKey,
});
const themeEngine = new ThemeEngine({
  root: document.documentElement,
  themes: {
    dark: {
      "--surface": "#111522",
      "--muted": "#929bb0",
      "--line": "rgba(165, 179, 214, .13)",
    },
    light: {
      "--surface": "#ffffff",
      "--muted": "#657087",
      "--line": "rgba(50, 64, 92, .16)",
    },
  },
});
const state = {
  modules: [],
  permissions: [],
  session: null,
  activePage: "overview",
  catalogSearch: "",
  pageData: null,
  pageError: "",
  connectionStatus: client.configured ? "checking" : "unconfigured",
  connectionError: "",
  busy: false,
  workspaceOutput: {},
  workspaceValues: {},
  molecule: null,
  svgInfo: null,
  media: null,
  preferences: { theme: "dark", language: "en" },
  workspaceBusy: {},
};
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function apps() {
  return state.modules.flatMap((module) => module.apps);
}

function appForRoute(route) {
  return apps().find((app) => app.route === route);
}

function moduleForApp(app) {
  return state.modules.find((module) => module.apps.includes(app));
}

function isPageAllowed(route) {
  const app = appForRoute(route);
  if (!app || app.status !== "available") return false;
  const module = moduleForApp(app);
  const requiresPermission = app.view === "supabase-table" || module?.id === "ai-routing";
  return !requiresPermission || hasPermission(state.permissions, app.permission);
}

function renderNavigation() {
  return apps().filter((app) => app.navigation !== false && isPageAllowed(app.route)).map((app) => `
    <button class="nav-link ${state.activePage === app.route ? "is-active" : ""}" data-page="${escapeHtml(app.route)}">
      <span class="nav-indicator"></span><span>${escapeHtml(app.name)}</span>
    </button>
  `).join("");
}

function renderConnectionPanel() {
  if (!client.configured) {
    return `
      <div class="connection-panel">
        <span class="status-dot is-warning"></span>
        <div><strong>Supabase not configured</strong><small>Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.</small></div>
      </div>
    `;
  }
  if (state.session?.user) {
    return `
      <div class="connection-panel">
        <span class="status-dot is-online"></span>
        <div class="connection-user"><strong>Connected</strong><small>${escapeHtml(state.session.user.email)}</small></div>
        <button class="text-button" data-action="sign-out" ${state.busy ? "disabled" : ""}>Sign out</button>
      </div>
    `;
  }
  const statusClass = state.connectionStatus === "connected"
    ? "is-online"
    : state.connectionStatus === "offline" || state.connectionStatus === "error"
      ? "is-offline"
      : "is-warning";
  const statusLabel = state.connectionStatus === "connected"
    ? "Supabase reachable"
    : state.connectionStatus === "offline"
      ? "Supabase unreachable"
      : state.connectionStatus === "error"
        ? "Supabase check failed"
      : "Checking connection";
  return `
    <form class="sign-in-form" id="sign-in-form">
      <div class="connection-heading"><span class="status-dot ${statusClass}"></span><strong>${statusLabel}</strong></div>
      <label>Email<input name="email" type="email" autocomplete="username" required></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="button button-small button-full" type="submit" ${state.busy ? "disabled" : ""}>Sign in</button>
    </form>
  `;
}

function renderConnectionStatus() {
  const statusText = {
    checking: "Checking Supabase",
    connected: "Supabase reachable",
    offline: "Supabase unreachable",
    error: "Supabase check failed",
    unconfigured: "Supabase not configured",
  }[state.connectionStatus];
  const statusClass = state.connectionStatus === "connected"
    ? "is-online"
    : state.connectionStatus === "checking" || state.connectionStatus === "unconfigured"
      ? "is-warning"
      : "is-offline";
  const authStatus = state.session?.user?.email
    ? `Signed in · ${escapeHtml(state.session.user.email)}`
    : "Signed out";
  return `
    <div class="topbar-status" role="status" aria-live="polite">
      <span class="status-dot ${statusClass}"></span>
      <span><strong>${statusText}</strong><small>Auth · ${authStatus}</small>${state.connectionError ? `<small>${escapeHtml(state.connectionError)}</small>` : ""}</span>
    </div>
  `;
}

function renderModuleCard(module) {
  const ready = module.status === "available";
  const appCount = module.apps.length;
  const appSummary = appCount === 1 ? "1 app" : `${appCount} apps`;
  const targetApp = module.apps.find(({ view }) => view === "module-workspace")
    ?? module.apps.find(({ id }) => id === "packages")
    ?? module.apps.find(({ id }) => id === "module-catalog");
  const action = targetApp
    ? `<button class="text-button module-open" data-page="${escapeHtml(targetApp.route)}">Open workspace <span aria-hidden="true">→</span></button>`
    : "";
  return `
    <article class="module-card">
      <div class="module-card-top">
        <span class="module-mark">${escapeHtml(module.name.slice(0, 1))}</span>
        <span class="status-pill is-ready">${ready ? "Workspace ready" : "Unavailable"}</span>
      </div>
      <h3>${escapeHtml(module.name)}</h3>
      <p>${escapeHtml(module.description)}</p>
      <span class="module-meta">${appSummary}</span>
      ${action}
    </article>
  `;
}

function renderOverview() {
  const ready = state.modules.filter((module) => module.apps.some((app) => app.view === "module-workspace")).length;
  return `
    <section class="welcome-row">
      <div>
        <p class="eyebrow">YOUR WORKSPACE</p>
        <h1>Everything in its place.</h1>
        <p class="lede">A modular home for your tools, with access and data governed at the source.</p>
      </div>
      <button class="button button-primary" data-page="catalog">Explore modules <span aria-hidden="true">→</span></button>
    </section>
    <section class="metrics-row" aria-label="Catalog summary">
      <div class="metric-card"><span>Tracked modules</span><strong>${state.modules.length}</strong><small>Loaded from module catalogs</small></div>
      <div class="metric-card"><span>Workspaces</span><strong>${ready}</strong><small>Interactive tools in this shell</small></div>
      <div class="metric-card"><span>Supabase</span><strong>${client.configured ? "Ready" : "—"}</strong><small>${client.configured ? "Project URL and anon key loaded" : "Configure project credentials"}</small></div>
    </section>
    <section class="section-block">
      <div class="section-heading"><div><p class="eyebrow">MODULES</p><h2>Workspace modules</h2></div><button class="text-button" data-page="catalog">View catalog <span aria-hidden="true">→</span></button></div>
      <div class="module-grid">${state.modules.map(renderModuleCard).join("")}</div>
    </section>
  `;
}

function moduleMatches(module, query) {
  const searchText = [
    module.name,
    module.description,
    module.blocker ?? "",
    ...module.apps.flatMap((app) => [app.name, app.description]),
  ].join(" ").toLocaleLowerCase();
  return searchText.includes(query);
}

function renderCatalog() {
  const query = state.catalogSearch.trim().toLocaleLowerCase();
  const visibleModules = state.modules.filter((module) => !query || moduleMatches(module, query));
  return `
    <section class="page-intro">
      <p class="eyebrow">DISCOVER</p><h1>Module catalog</h1>
      <p class="lede">A single atomic catalog powers navigation and module workspaces. Search for a task or domain.</p>
      <label class="catalog-search">
        <span class="visually-hidden">Search modules</span>
        <input id="module-search" type="search" value="${escapeHtml(state.catalogSearch)}" placeholder="Search modules" autocomplete="off">
      </label>
    </section>
    <div class="module-grid">${visibleModules.map(renderModuleCard).join("")}</div>
    <div id="catalog-empty" class="empty-state" ${visibleModules.length > 0 ? "hidden" : ""}><h2>No matching modules</h2><p>Try a different search.</p></div>
  `;
}

function renderRows() {
  if (state.pageError) {
    return `<div class="notice notice-error" role="alert">${escapeHtml(state.pageError)}</div>`;
  }
  if (state.pageData === null) {
    return `<div class="empty-state"><span class="spinner" aria-hidden="true"></span><p>Loading from Supabase…</p></div>`;
  }
  if (state.pageData.length === 0) {
    return `<div class="empty-state"><span class="empty-icon" aria-hidden="true">—</span><h2>No records yet</h2><p>This view is connected to Supabase. It will show records when the configured project contains authorized data.</p></div>`;
  }

  if (appForRoute(state.activePage)?.id === "packages") {
    return `
      <div class="data-grid">
        ${state.pageData.map((item) => `
          <article class="data-card">
            <div class="data-card-top"><span class="status-pill ${item.active ? "is-ready" : "is-blocked"}">${item.active ? "Active" : "Inactive"}</span></div>
            <h2>${escapeHtml(item.name)}</h2><p>${escapeHtml(item.description)}</p>
          </article>
        `).join("")}
      </div>
    `;
  }

  return `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Package</th><th>Status</th><th>Current period</th></tr></thead>
        <tbody>
          ${state.pageData.map((item) => `
            <tr>
              <td>${escapeHtml(item.package?.name ?? "Package unavailable")}</td>
              <td><span class="status-pill ${item.status === "active" || item.status === "trialing" ? "is-ready" : "is-blocked"}">${escapeHtml(item.status)}</span></td>
              <td>${escapeHtml(formatDate(item.current_period_start))} – ${escapeHtml(formatDate(item.current_period_end))}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function formatDate(value) {
  if (!value) return "Not set";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Invalid date" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function renderDataPage() {
  const app = appForRoute(state.activePage);
  if (!client.configured) {
    return `<div class="notice notice-warning" role="status">Set the Vite Supabase environment variables to load ${escapeHtml(app.name)}.</div>`;
  }
  if (!state.session) {
    return `<div class="notice notice-warning" role="status">Sign in with a Supabase account to view ${escapeHtml(app.name)}.</div>`;
  }
  if (!isPageAllowed(state.activePage)) {
    return `<div class="notice notice-warning" role="status">Your account does not have the <code>${escapeHtml(app.permission)}</code> permission. Access is denied by default.</div>`;
  }
  return renderRows();
}

function renderContent() {
  const app = appForRoute(state.activePage);
  if (app?.view === "overview") return renderOverview();
  if (app?.view === "catalog") return renderCatalog();
  if (app?.view === "supabase-table") return renderDataPage();
  if (app?.view === "module-workspace") {
    const module = moduleForApp(app);
    if (module?.id === "ai-routing" && !isPageAllowed(app.route)) {
      const reason = !client.configured
        ? "Configure Supabase before using the protected AI router."
        : !state.session
          ? "Sign in to Supabase before using the protected AI router."
          : `Your account needs the ${app.permission} permission.`;
      return `<div class="notice notice-warning" role="status">${escapeHtml(reason)} AI access is denied by default; the Edge Function checks this permission again.</div>`;
    }
    return renderModuleWorkspace(module, {
      output: state.workspaceOutput[module.id] ?? "",
      molecule: state.molecule,
      svgInfo: state.svgInfo,
      media: state.media,
      preferences: state.preferences,
      busy: Boolean(state.workspaceBusy[module.id]),
      values: state.workspaceValues[module.id] ?? {},
    });
  }
  return `<div class="notice notice-warning">This catalog view is not available.</div>`;
}

function render() {
  root.innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="#" data-page="overview" aria-label="HUE-SIGMA OS home">
        <span class="brand-mark">H</span><span class="brand-name">HUE-SIGMA<span>OS</span></span>
      </a>
      <div class="workspace-label">WORKSPACE</div>
      <nav class="primary-nav" aria-label="Primary navigation">${renderNavigation()}</nav>
      <div class="sidebar-bottom">
        <div class="sidebar-caption">ACCOUNT & CONNECTION</div>
        ${renderConnectionPanel()}
        <div class="sidebar-footnote">Atomic access · Supabase-backed</div>
      </div>
    </aside>
    <main class="main-panel">
      <header class="topbar">
        <div class="breadcrumb"><span>HUE-SIGMA OS</span><span class="breadcrumb-separator">/</span><strong>${escapeHtml(appForRoute(state.activePage)?.name ?? "Workspace")}</strong></div>
        ${renderConnectionStatus()}
      </header>
      <div class="content">
        ${state.pageError && state.activePage === "overview" ? `<div class="notice notice-error" role="alert">${escapeHtml(state.pageError)}</div>` : ""}
        ${renderContent()}
      </div>
    </main>
  `;
  root.querySelectorAll("[data-page]").forEach((button) => {
    button.addEventListener("click", () => void navigate(button.dataset.page));
  });
  root.querySelector("#module-search")?.addEventListener("input", (event) => {
    state.catalogSearch = event.currentTarget.value;
    const grid = root.querySelector(".module-grid");
    const query = state.catalogSearch.trim().toLocaleLowerCase();
    const visibleModules = state.modules.filter((module) => !query || moduleMatches(module, query));
    grid.innerHTML = visibleModules.map(renderModuleCard).join("");
    root.querySelector("#catalog-empty").hidden = visibleModules.length > 0;
  });
  root.querySelector("#sign-in-form")?.addEventListener("submit", (event) => void handleSignIn(event));
  root.querySelector('[data-action="sign-out"]')?.addEventListener("click", () => void handleSignOut());
  root.querySelectorAll("[data-workspace-form]").forEach((form) => {
    form.addEventListener("submit", (event) => void handleWorkspaceSubmit(event));
  });
  root.querySelector("[data-svg-file]")?.addEventListener("change", (event) => void handleSvgFile(event));
  root.querySelector("[data-media-file]")?.addEventListener("change", (event) => handleMediaFile(event));
  root.querySelector("[data-theme-select]")?.addEventListener("change", (event) => {
    state.preferences.theme = event.currentTarget.value;
    themeEngine.apply(state.preferences.theme);
  });
  root.querySelector("[data-language-select]")?.addEventListener("change", (event) => {
    state.preferences.language = event.currentTarget.value;
    document.documentElement.lang = state.preferences.language;
    document.documentElement.dir = state.preferences.language === "ar" ? "rtl" : "ltr";
  });
  root.querySelector("[data-molecule-rotation]")?.addEventListener("input", (event) => {
    const svg = renderMoleculeSvg(state.molecule, Number(event.currentTarget.value));
    const holder = root.querySelector("[data-molecule-svg]");
    if (holder) holder.innerHTML = svg;
  });
}

async function loadPageData(app) {
  state.pageData = null;
  state.pageError = "";
  render();
  try {
    state.pageData = await client.select(app.table, app.select);
  } catch (error) {
    state.pageError = error.message;
  }
  render();
}

async function navigate(page, { historyMode = "push" } = {}) {
  const resolved = resolveCatalogRoute(page);
  if (!resolved) return false;
  const { app } = resolved;
  if (!isPageAllowed(app.route) && app.view !== "module-workspace") return false;
  state.activePage = app.route;
  updateRouteHistory(app.route, historyMode);
  state.pageData = null;
  state.pageError = "";
  render();
  if (app.view === "supabase-table" && client.configured && state.session) {
    await loadPageData(app);
  }
  return true;
}

function updateRouteHistory(route, mode) {
  if (mode === "none") return;
  const url = `#${route}`;
  if (mode === "replace") history.replaceState(null, "", url);
  else history.pushState(null, "", url);
}

function resolveCatalogRoute(value) {
  const app = apps().find((entry) => entry.route === value || entry.id === value);
  return app ? { app, route: app.route } : null;
}

async function handleWorkspaceSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const moduleId = form.dataset.workspaceForm;
    if (state.workspaceBusy[moduleId]) return;
    const formData = new FormData(form);
    state.workspaceValues[moduleId] = Object.fromEntries(formData.entries());
    if (moduleId === "ai-routing") state.workspaceValues[moduleId].fusion = formData.has("fusion");
    state.workspaceBusy[moduleId] = true;
    state.workspaceOutput[moduleId] = `<span class="tool-pending">Working…</span>`;
    render();
    try {
      let output;
      if (moduleId === "accounting-erp") {
        const costs = Object.fromEntries(
          ["fabric", "accessories", "cutting", "finishing", "packaging", "overhead", "wastagePercent"]
            .map((key) => [key, Number(formData.get(key))]),
        );
        const result = calculateUnitCost(costs);
        output = `Material including wastage: <strong>${formatUsd(result.material)}</strong><br>Total unit cost: <strong>${formatUsd(result.total)}</strong>`;
      } else if (moduleId === "global-trade") {
        const values = Object.fromEntries(
          ["goods", "freight", "insurance", "dutyPercent", "fees", "quantity"]
            .map((key) => [key, Number(formData.get(key))]),
        );
        const result = calculateLandedCost(values);
        output = `Customs value: <strong>${formatUsd(result.customsValue)}</strong><br>Duty: <strong>${formatUsd(result.duty)}</strong><br>Total shipment cost: <strong>${formatUsd(result.total)}</strong><br>Cost per unit: <strong>${formatUsd(result.unitCost)}</strong>`;
      } else if (moduleId === "simulation-3d") {
        state.molecule = await fetchPubChemCompound(String(formData.get("query") ?? ""));
        output = "Compound properties and coordinates retrieved from PubChem.";
      } else if (moduleId === "ai-routing") {
        const result = await client.invoke("ai-router", {
          prompt: String(formData.get("prompt") ?? ""),
          fusion: formData.get("fusion") === "on",
        });
        const fusionNote = result.fusionRequested
          ? result.fusionApplied
            ? "Multi-provider fusion completed."
            : `Fusion was not completed${result.fusionWarning ? `: ${result.fusionWarning}` : "; returning the available provider response."}`
          : "";
        output = `<strong>${escapeHtml(result.provider)} · ${escapeHtml(result.model)}</strong><p>${escapeHtml(result.text)}</p><small>Task: ${escapeHtml(result.task)} · Providers used: ${escapeHtml(result.contributors.join(", "))}${fusionNote ? `<br>${escapeHtml(fusionNote)}` : ""}</small>`;
      } else if (moduleId === "digital-media") {
        const vtt = formatSrtAsVtt(String(formData.get("srt") ?? ""));
        downloadText(vtt, "subtitles.vtt", "text/vtt;charset=utf-8");
        output = "WebVTT file generated from the supplied subtitle cues.";
      }
      state.workspaceOutput[moduleId] = output;
    } catch (error) {
      state.workspaceOutput[moduleId] = `<span class="tool-error">${escapeHtml(error.message)}</span>`;
    } finally {
      state.workspaceBusy[moduleId] = false;
      render();
    }
  }

async function handleSvgFile(event) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    const moduleId = "design-reverse-engineering";
    try {
      if (file.size > 5_000_000) throw new Error("Choose an SVG file smaller than 5 MB.");
      state.svgInfo = inspectSvg(await file.text());
      state.workspaceOutput[moduleId] = `Inspected <strong>${escapeHtml(file.name)}</strong>. Embedded active content was not executed.`;
    } catch (error) {
      state.svgInfo = null;
      state.workspaceOutput[moduleId] = `<span class="tool-error">${escapeHtml(error.message)}</span>`;
  }
    render();
  }

function handleMediaFile(event) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (state.media?.url) URL.revokeObjectURL(state.media.url);
    state.media = {
      name: file.name,
      type: file.type,
      size: file.size,
      url: URL.createObjectURL(file),
    };
    state.workspaceOutput["digital-media"] = "";
    render();
  }

function downloadText(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function handleSignIn(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  state.busy = true;
  state.pageError = "";
  render();
  try {
    state.session = await client.signIn(String(formData.get("email")), String(formData.get("password")));
    state.permissions = await client.getPermissions();
    state.activePage = "overview";
  } catch (error) {
    state.pageError = error.message;
  } finally {
    state.busy = false;
    render();
  }
}

async function handleSignOut() {
  state.busy = true;
  state.pageError = "";
  render();
  try {
    await client.signOut();
    state.session = null;
    state.permissions = [];
    state.pageData = null;
    state.activePage = "overview";
  } catch (error) {
    state.pageError = error.message;
  } finally {
    state.busy = false;
    render();
  }
}

async function start() {
  try {
    state.modules = await loadCatalog();
    if (client.configured) {
      state.session = await client.getSession();
      await checkSupabaseConnection();
      window.setInterval(() => void checkSupabaseConnection(), 30_000);
      window.addEventListener("online", () => void checkSupabaseConnection());
      window.addEventListener("offline", () => {
        state.connectionStatus = "offline";
        state.connectionError = "Browser reports that this device is offline.";
        render();
      });
      client.onAuthStateChange((_event, session) => {
        state.session = session;
        if (!session) {
          state.permissions = [];
          state.pageData = null;
          state.activePage = "overview";
        } else {
          window.setTimeout(() => {
            void refreshPermissions();
          }, 0);
        }
        render();
      });
    }
    themeEngine.apply(state.preferences.theme);
    document.documentElement.lang = state.preferences.language;
    document.documentElement.dir = "ltr";
    if (client.configured && state.session) {
      await refreshPermissions();
    }
    const initialRoute = location.hash ? location.hash.slice(1) : "overview";
    if (!await navigate(initialRoute, { historyMode: "replace" })) {
      await navigate("overview", { historyMode: "replace" });
    }
  } catch (error) {
    root.innerHTML = `<main class="fatal-error"><p class="eyebrow">HUE-SIGMA OS</p><h1>Workspace could not start</h1><p>${escapeHtml(error.message)}</p></main>`;
  }
}

async function checkSupabaseConnection() {
  if (!client.configured) {
    state.connectionStatus = "unconfigured";
    return;
  }
  state.connectionStatus = "checking";
  render();
  try {
    await client.checkConnection();
    state.connectionStatus = "connected";
    state.connectionError = "";
  } catch (error) {
    state.connectionStatus = error.name === "SupabaseHealthCheckError" ? "error" : "offline";
    state.connectionError = error.message;
  }
  render();
}

async function refreshPermissions() {
  if (!client.configured || !state.session) return;
  try {
    state.permissions = await client.getPermissions();
    state.pageError = "";
  } catch (error) {
    state.permissions = [];
    state.pageError = error.message;
  }
  render();
}

window.addEventListener("popstate", () => {
  const route = location.hash ? location.hash.slice(1) : "overview";
  void navigate(route, { historyMode: "none" });
});

void start();

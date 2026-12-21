import { loadCatalog } from "./core/catalog.js";
import { config } from "./core/config.js";
import { hasPermission } from "./core/permissions.js";
import { SupabaseClient } from "./core/supabase.js";

const root = document.querySelector("#app");
const client = new SupabaseClient({
  url: config.supabaseUrl,
  anonKey: config.supabaseAnonKey,
});
const state = {
  modules: [],
  permissions: [],
  session: null,
  activePage: "overview",
  pageData: null,
  pageError: "",
  busy: false,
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

function pageTitle(page) {
  return {
    overview: "Overview",
    catalog: "Module catalog",
    packages: "Packages",
    subscriptions: "Subscriptions",
  }[page] ?? "Overview";
}

function isPageAllowed(page) {
  const permissions = {
    packages: "billing.packages.read",
    subscriptions: "billing.subscriptions.read",
  };
  return !permissions[page] || hasPermission(state.permissions, permissions[page]);
}

function renderNavigation() {
  const items = [
    { id: "overview", label: "Overview" },
    { id: "catalog", label: "Module catalog" },
  ];
  if (isPageAllowed("packages")) items.push({ id: "packages", label: "Packages" });
  if (isPageAllowed("subscriptions")) items.push({ id: "subscriptions", label: "Subscriptions" });
  return items.map(({ id, label }) => `
    <button class="nav-link ${state.activePage === id ? "is-active" : ""}" data-page="${id}">
      <span class="nav-indicator"></span><span>${label}</span>
    </button>
  `).join("");
}

function renderConnectionPanel() {
  if (!client.configured) {
    return `
      <div class="connection-panel">
        <span class="status-dot is-warning"></span>
        <div><strong>Supabase not configured</strong><small>Set project URL and anon key in src/core/config.js.</small></div>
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
  return `
    <form class="sign-in-form" id="sign-in-form">
      <div class="connection-heading"><span class="status-dot is-online"></span><strong>Supabase ready</strong></div>
      <label>Email<input name="email" type="email" autocomplete="username" required></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
      <button class="button button-small button-full" type="submit" ${state.busy ? "disabled" : ""}>Sign in</button>
    </form>
  `;
}

function renderModuleCard(module) {
  const ready = module.status === "available";
  const appCount = module.apps.length;
  const appSummary = appCount === 1 ? "1 app" : `${appCount} apps`;
  return `
    <article class="module-card ${ready ? "" : "is-blocked"}">
      <div class="module-card-top">
        <span class="module-mark">${escapeHtml(module.name.slice(0, 1))}</span>
        <span class="status-pill ${ready ? "is-ready" : "is-blocked"}">${ready ? "Available" : "Source required"}</span>
      </div>
      <h3>${escapeHtml(module.name)}</h3>
      <p>${escapeHtml(module.description)}</p>
      ${ready
        ? `<span class="module-meta">${appSummary}</span>`
        : `<p class="blocker">${escapeHtml(module.blocker)}</p>`}
    </article>
  `;
}

function renderOverview() {
  const ready = state.modules.filter((module) => module.status === "available").length;
  const blocked = state.modules.length - ready;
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
      <div class="metric-card"><span>Available</span><strong>${ready}</strong><small>Catalog-backed workspace and billing</small></div>
      <div class="metric-card"><span>Source required</span><strong>${blocked}</strong><small>Not represented as working features</small></div>
    </section>
    <section class="section-block">
      <div class="section-heading"><div><p class="eyebrow">MODULES</p><h2>Workspace modules</h2></div><button class="text-button" data-page="catalog">View catalog <span aria-hidden="true">→</span></button></div>
      <div class="module-grid">${state.modules.map(renderModuleCard).join("")}</div>
    </section>
  `;
}

function renderCatalog() {
  return `
    <section class="page-intro">
      <p class="eyebrow">DISCOVER</p><h1>Module catalog</h1>
      <p class="lede">Every module is loaded from its own atomic catalog. Missing source is called out rather than filled with mock workflows.</p>
    </section>
    <div class="module-grid">${state.modules.map(renderModuleCard).join("")}</div>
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

  if (state.activePage === "packages") {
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
  if (!client.configured) {
    return `<div class="notice notice-warning" role="status">Connect a Supabase project in <code>src/core/config.js</code> to load real ${escapeHtml(state.activePage)} records.</div>`;
  }
  if (!state.session) {
    return `<div class="notice notice-warning" role="status">Sign in with a Supabase account to view ${escapeHtml(state.activePage)}.</div>`;
  }
  if (!isPageAllowed(state.activePage)) {
    return `<div class="notice notice-warning" role="status">Your account does not have the <code>${escapeHtml(state.activePage === "packages" ? "billing.packages.read" : "billing.subscriptions.read")}</code> permission. Access is denied by default.</div>`;
  }
  return renderRows();
}

function renderContent() {
  if (state.activePage === "overview") return renderOverview();
  if (state.activePage === "catalog") return renderCatalog();
  return renderDataPage();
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
        <div class="breadcrumb"><span>HUE-SIGMA OS</span><span class="breadcrumb-separator">/</span><strong>${escapeHtml(pageTitle(state.activePage))}</strong></div>
        <div class="topbar-status"><span class="status-dot ${client.configured ? "is-online" : "is-warning"}"></span>${client.configured ? "Backend configured" : "Local catalog"}</div>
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
  root.querySelector("#sign-in-form")?.addEventListener("submit", (event) => void handleSignIn(event));
  root.querySelector('[data-action="sign-out"]')?.addEventListener("click", () => void handleSignOut());
}

async function loadPageData(page) {
  state.pageData = null;
  state.pageError = "";
  render();
  try {
    if (page === "packages") {
      state.pageData = await client.select("packages", "select=id,name,description,active,created_at&order=created_at.desc");
    } else {
      state.pageData = await client.select("subscriptions", "select=id,status,current_period_start,current_period_end,package:packages(name)&order=created_at.desc");
    }
  } catch (error) {
    state.pageError = error.message;
  }
  render();
}

async function navigate(page) {
  const knownPages = new Set(["overview", "catalog", "packages", "subscriptions"]);
  if (!knownPages.has(page)) return;
  if ((page === "packages" || page === "subscriptions") && !isPageAllowed(page)) return;
  state.activePage = page;
  state.pageData = null;
  state.pageError = "";
  render();
  if (page === "packages" || page === "subscriptions") {
    if (client.configured && state.session && isPageAllowed(page)) await loadPageData(page);
  }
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
    state.session = client.session;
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
    state.session = client.session;
    if (client.configured && state.session) {
      try {
        state.permissions = await client.getPermissions();
      } catch (error) {
        state.pageError = error.message;
      }
    }
    render();
  } catch (error) {
    root.innerHTML = `<main class="fatal-error"><p class="eyebrow">HUE-SIGMA OS</p><h1>Workspace could not start</h1><p>${escapeHtml(error.message)}</p></main>`;
  }
}

void start();

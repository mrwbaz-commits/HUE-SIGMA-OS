import {
  escapeWorkspaceHtml,
  renderMoleculeSvg,
} from "../core/workspaces.js";

const field = (label, name, options = {}) => {
  const { value = "0", step = "0.01", min = "0", max, currentValue } = options;
  return `
  <label class="tool-field">${label}
    <input name="${name}" type="number" min="${min}" ${max ? `max="${max}"` : ""} step="${step}" value="${escapeWorkspaceHtml(currentValue ?? value)}" required>
  </label>
`;
};

function renderOutput(output) {
  return output ? `<div class="tool-result" role="status">${output}</div>` : "";
}

function renderAiRouter(output, busy, values) {
  return `
    <section class="tool-card">
      <p class="eyebrow">MULTI-PROVIDER ORCHESTRATION</p>
      <h2>Route a prompt</h2>
      <p class="tool-copy">The Supabase Edge Function classifies the request, selects an enabled provider, and keeps provider keys server-side. Prompts are sent to the configured provider and are not saved here.</p>
      <form data-workspace-form="ai-routing" class="tool-form">
        <label class="tool-field">Prompt<textarea name="prompt" rows="5" minlength="1" maxlength="12000" required>${escapeWorkspaceHtml(values.prompt ?? "")}</textarea></label>
        <label class="tool-check"><input name="fusion" type="checkbox" ${values.fusion ? "checked" : ""}> Run multi-provider fusion (uses multiple provider calls)</label>
        <button class="button button-primary" type="submit" ${busy ? "disabled" : ""}>Route prompt</button>
      </form>
      ${renderOutput(output)}
    </section>
  `;
}

function renderAccounting(output, busy, values) {
  return `
    <section class="tool-card">
      <p class="eyebrow">MIRO ERP · COSTING ENGINE</p>
      <h2>Calculate unit cost</h2>
      <p class="tool-copy">Enter costs from your own records. Material wastage is applied before the six cost elements are totaled; nothing is stored.</p>
      <form data-workspace-form="accounting-erp" class="tool-form">
        <div class="tool-fields">
          ${field("Fabric / leather (USD)", "fabric", { currentValue: values.fabric })}
          ${field("Accessories (USD)", "accessories", { currentValue: values.accessories })}
          ${field("Cutting (USD)", "cutting", { currentValue: values.cutting })}
          ${field("Sewing / finishing (USD)", "finishing", { currentValue: values.finishing })}
          ${field("Pressing / packaging (USD)", "packaging", { currentValue: values.packaging })}
          ${field("Machine overhead (USD)", "overhead", { currentValue: values.overhead })}
          ${field("Wastage (%)", "wastagePercent", { max: "100", currentValue: values.wastagePercent })}
        </div>
        <button class="button button-primary" type="submit" ${busy ? "disabled" : ""}>Calculate</button>
      </form>
      ${renderOutput(output)}
    </section>
  `;
}

function renderTrade(output, busy, values) {
  return `
    <section class="tool-card">
      <p class="eyebrow">CLOUDMIRROR · TRADE COSTING</p>
      <h2>Calculate landed cost</h2>
      <p class="tool-copy">Estimate from the shipment values and tariff rate you provide. This calculator does not supply exchange rates, tariff advice, or fabricated market data.</p>
      <form data-workspace-form="global-trade" class="tool-form">
        <div class="tool-fields">
          ${field("Goods value (USD)", "goods", { currentValue: values.goods })}
          ${field("Freight (USD)", "freight", { currentValue: values.freight })}
          ${field("Insurance (USD)", "insurance", { currentValue: values.insurance })}
          ${field("Duty rate (%)", "dutyPercent", { max: "100", currentValue: values.dutyPercent })}
          ${field("Other fees (USD)", "fees", { currentValue: values.fees })}
          ${field("Quantity", "quantity", { value: "1", step: "1", min: "1", currentValue: values.quantity })}
        </div>
        <button class="button button-primary" type="submit" ${busy ? "disabled" : ""}>Calculate landed cost</button>
      </form>
      ${renderOutput(output)}
    </section>
  `;
}

function renderSimulation(output, molecule, busy, values) {
  const moleculePanel = molecule ? `
    <div class="molecule-panel">
      <div class="molecule-metadata">
        <strong>${escapeWorkspaceHtml(molecule.title)}</strong>
        <span>${escapeWorkspaceHtml(molecule.formula)} · ${escapeWorkspaceHtml(molecule.molecularWeight)} g/mol · CID ${molecule.cid}</span>
        <a href="${molecule.url}" target="_blank" rel="noopener noreferrer">Verify on PubChem ↗</a>
      </div>
      <div data-molecule-svg>${renderMoleculeSvg(molecule)}</div>
      <label class="tool-field">Rotate structure
        <input data-molecule-rotation type="range" min="0" max="360" value="0">
      </label>
      <small>${molecule.atoms.length} atoms · ${molecule.bonds.length} bonds · 3D coordinates supplied by PubChem</small>
    </div>` : "";
  return `
    <section class="tool-card">
      <p class="eyebrow">NEXORA · VERIFIED CHEMISTRY DATA</p>
      <h2>Explore a molecular structure</h2>
      <p class="tool-copy">Compound properties and 3D coordinates are fetched live from NCBI PubChem. No predicted pharmacology or synthetic sample data is shown.</p>
      <form data-workspace-form="simulation-3d" class="tool-form tool-inline-form">
        <label class="tool-field">Compound name<input name="query" type="search" maxlength="160" value="${escapeWorkspaceHtml(values.query ?? "")}" placeholder="Search a compound" required></label>
        <button class="button button-primary" type="submit" ${busy ? "disabled" : ""}>Search PubChem</button>
      </form>
      ${renderOutput(output)}
      ${moleculePanel}
      <a class="source-link" href="https://pubchem.ncbi.nlm.nih.gov/" target="_blank" rel="noopener noreferrer">NCBI PubChem PUG REST documentation ↗</a>
    </section>
  `;
}

function renderDesign(output, svgInfo) {
  const info = svgInfo ? `
    <dl class="tool-facts">
      <div><dt>Canvas width</dt><dd>${svgInfo.width} SVG units</dd></div>
      <div><dt>Canvas height</dt><dd>${svgInfo.height} SVG units</dd></div>
      <div><dt>Elements</dt><dd>${svgInfo.elements}</dd></div>
      <div><dt>Active content found</dt><dd>${svgInfo.scripts} script / foreignObject elements (not executed)</dd></div>
    </dl>` : "";
  return `
    <section class="tool-card">
      <p class="eyebrow">MIRO PARAMETRIC DESIGN · INPUT INSPECTION</p>
      <h2>Inspect a design file</h2>
      <p class="tool-copy">Measure an SVG supplied by you. The document is parsed as XML, never embedded or executed. Dimensions are only reported when the source includes a numeric viewBox.</p>
      <label class="tool-field">SVG file<input data-svg-file type="file" accept=".svg,image/svg+xml"></label>
      ${renderOutput(output)}
      ${info}
    </section>
  `;
}

function renderMedia(output, media, busy, values) {
  const preview = media ? `
    <div class="media-preview">
      ${media.type.startsWith("video/")
        ? `<video controls playsinline src="${escapeWorkspaceHtml(media.url)}"></video>`
        : media.type.startsWith("audio/")
          ? `<audio controls src="${escapeWorkspaceHtml(media.url)}"></audio>`
          : `<img src="${escapeWorkspaceHtml(media.url)}" alt="Selected local media preview">`}
      <p>${escapeWorkspaceHtml(media.name)} · ${formatBytes(media.size)} · ${escapeWorkspaceHtml(media.type || "unknown media type")}</p>
    </div>` : "";
  return `
    <section class="tool-card">
      <p class="eyebrow">HUE SIGMA DIGITAL MEDIA NETWORK</p>
      <h2>Local media and subtitle tools</h2>
      <p class="tool-copy">Preview a file in this browser session or convert supplied SRT cues to WebVTT. Media is not uploaded or persisted.</p>
      <label class="tool-field">Choose media<input data-media-file type="file" accept="audio/*,video/*,image/*"></label>
      ${preview}
      <form data-workspace-form="digital-media" class="tool-form">
        <label class="tool-field">SRT subtitle cues<textarea name="srt" rows="7" placeholder="1&#10;00:00:01,000 --> 00:00:03,000&#10;Your subtitle text">${escapeWorkspaceHtml(values.srt ?? "")}</textarea></label>
        <button class="button button-primary" type="submit" ${busy ? "disabled" : ""}>Convert and download VTT</button>
      </form>
      ${renderOutput(output)}
    </section>
  `;
}

function renderPreferences(output, preferences) {
  return `
    <section class="tool-card">
      <p class="eyebrow">THEME ENGINE · INTERNATIONALIZATION</p>
      <h2>Personalize this workspace</h2>
      <p class="tool-copy">Choose a display theme and interface direction. These preferences apply to the current session.</p>
      <div class="tool-fields">
        <label class="tool-field">Theme
          <select data-theme-select>
            <option value="dark" ${preferences.theme === "dark" ? "selected" : ""}>Midnight</option>
            <option value="light" ${preferences.theme === "light" ? "selected" : ""}>Light</option>
          </select>
        </label>
        <label class="tool-field">Language and direction
          <select data-language-select>
            <option value="en" ${preferences.language === "en" ? "selected" : ""}>English · LTR</option>
            <option value="ar" ${preferences.language === "ar" ? "selected" : ""}>العربية · RTL</option>
          </select>
        </label>
      </div>
      ${renderOutput(output)}
    </section>
  `;
}

export function renderModuleWorkspace(module, options = {}) {
  const {
    output = "",
    molecule = null,
    svgInfo = null,
    media = null,
    preferences = {},
    busy = false,
    values = {},
  } = options;
  const workspace = {
    "ai-routing": () => renderAiRouter(output, busy, values),
    "accounting-erp": () => renderAccounting(output, busy, values),
    "simulation-3d": () => renderSimulation(output, molecule, busy, values),
    "design-reverse-engineering": () => renderDesign(output, svgInfo),
    "themes-i18n": () => renderPreferences(output, preferences),
    "digital-media": () => renderMedia(output, media, busy, values),
    "global-trade": () => renderTrade(output, busy, values),
  }[module.id];

  return `
    <section class="page-intro">
      <p class="eyebrow">${escapeWorkspaceHtml(module.name)}</p>
      <h1>${escapeWorkspaceHtml(module.name)}</h1>
      <p class="lede">${escapeWorkspaceHtml(module.description)}</p>
      <button class="text-button" data-page="catalog">← Back to module catalog</button>
    </section>
    ${workspace ? workspace() : `<div class="notice notice-warning">No workspace is registered for this module.</div>`}
  `;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

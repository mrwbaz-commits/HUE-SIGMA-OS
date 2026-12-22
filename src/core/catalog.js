import { getSupabaseClient } from "./supabase.js";

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const permissionPattern = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const supportedViews = new Set(["overview", "catalog", "supabase-table", "module-workspace"]);

export async function loadCatalog() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return [];
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    return [];
  }

  await supabase.rpc("claim_initial_cockpit_owner");

  const { data, error } = await supabase
    .from("cockpit_catalog")
    .select("*")
    .eq("is_active", true);

  if (error || !Array.isArray(data)) {
    return [];
  }

  const catalog = {
    schemaVersion: 1,
    modules: data.map((row) => ({
      id: row.module_key,
      name: row.title,
      description: row.metadata?.description ?? "",
      status: "available",
      apps: row.metadata?.apps ?? [],
      references: row.metadata?.references ?? []
    }))
  };

  validateAtomicCatalog(catalog);
  return catalog.modules;
}

export function validateAtomicCatalog(catalog) {
  if (!catalog || catalog.schemaVersion !== 1 || !Array.isArray(catalog.modules)) {
    throw new Error("Atomic catalog has an unsupported format.");
  }

  const moduleIds = new Set();
  const appIds = new Set();
  const routes = new Set();
  const permissions = new Set();

  for (const module of catalog.modules) {
    if (
      !module
      || !idPattern.test(module.id)
      || moduleIds.has(module.id)
      || typeof module.name !== "string"
      || typeof module.description !== "string"
      || !["available", "source-required"].includes(module.status)
      || !Array.isArray(module.apps)
      || (module.references !== undefined && !Array.isArray(module.references))
    ) {
      throw new Error("Atomic catalog contains an invalid module.");
    }
    moduleIds.add(module.id);

    if (module.status === "source-required" && typeof module.blocker !== "string") {
      throw new Error(`Module "${module.id}" must explain why its source is required.`);
    }

    for (const reference of module.references ?? []) {
      let referenceUrl;
      try {
        referenceUrl = new URL(reference.url);
      } catch {
        throw new Error(`Module "${module.id}" contains an invalid reference URL.`);
      }
      if (typeof reference.name !== "string" || referenceUrl.protocol !== "https:") {
        throw new Error(`Module "${module.id}" contains an invalid reference.`);
      }
    }

    for (const app of module.apps) {
      if (
        !app
        || !idPattern.test(app.id)
        || appIds.has(app.id)
        || !idPattern.test(app.route)
        || routes.has(app.route)
        || typeof app.name !== "string"
        || typeof app.description !== "string"
        || !supportedViews.has(app.view)
        || (app.permission !== null && !permissionPattern.test(app.permission))
        || !["available", "source-required"].includes(app.status)
        || (app.navigation !== undefined && typeof app.navigation !== "boolean")
      ) {
        throw new Error(`Module "${module.id}" contains an invalid or duplicate app.`);
      }

      if (app.permission && permissions.has(app.permission)) {
        throw new Error(`Atomic permission "${app.permission}" is assigned more than once.`);
      }
      appIds.add(app.id);
      routes.add(app.route);
      if (app.permission) permissions.add(app.permission);

      if (app.view === "supabase-table" && (
        typeof app.table !== "string"
        || !idPattern.test(app.table)
        || typeof app.select !== "string"
        || app.select.length === 0
      )) {
        throw new Error(`App "${app.id}" has an invalid Supabase data source.`);
      }
      if (app.status === "source-required" && typeof app.blocker !== "string") {
        throw new Error(`App "${app.id}" must explain why its source is required.`);
      }
    }
  }

  return catalog;
}

const moduleIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const permissionPattern = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const routePattern = /^\/[a-z0-9]+(?:[/-][a-z0-9]+)*$/;

export async function loadCatalog(fetcher = fetch) {
  const manifestResponse = await fetcher("./src/modules/manifest.json");
  if (!manifestResponse.ok) {
    throw new Error(`Unable to load module manifest (${manifestResponse.status}).`);
  }

  const manifest = await manifestResponse.json();
  if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.modules)) {
    throw new Error("Module manifest has an unsupported format.");
  }

  const seen = new Set();
  const modules = await Promise.all(manifest.modules.map(async (entry) => {
    if (!entry || !moduleIdPattern.test(entry.id) || typeof entry.catalog !== "string") {
      throw new Error("Module manifest contains an invalid entry.");
    }
    if (seen.has(entry.id)) {
      throw new Error(`Module manifest contains duplicate id "${entry.id}".`);
    }
    seen.add(entry.id);

    const response = await fetcher(`./src/modules/${entry.catalog}`);
    if (!response.ok) {
      throw new Error(`Unable to load catalog for "${entry.id}" (${response.status}).`);
    }
    const catalog = await response.json();
    validateModuleCatalog(catalog, entry.id);
    return { ...catalog.module, apps: catalog.apps };
  }));

  return modules;
}

export function validateModuleCatalog(catalog, expectedId) {
  if (
    !catalog
    || catalog.schemaVersion !== 1
    || !catalog.module
    || catalog.module.id !== expectedId
    || !moduleIdPattern.test(catalog.module.id)
    || typeof catalog.module.name !== "string"
    || !["available", "source-required"].includes(catalog.module.status)
    || !Array.isArray(catalog.apps)
  ) {
    throw new Error(`Catalog "${expectedId}" has an unsupported format.`);
  }

  const appIds = new Set();
  const appRoutes = new Set();
  for (const app of catalog.apps) {
    if (
      !app
      || !moduleIdPattern.test(app.id)
      || typeof app.name !== "string"
      || typeof app.description !== "string"
      || !permissionPattern.test(app.permission)
      || typeof app.route !== "string"
      || !routePattern.test(app.route)
      || appIds.has(app.id)
      || appRoutes.has(app.route)
      || !["available", "source-required"].includes(app.status)
    ) {
      throw new Error(`Catalog "${expectedId}" contains an invalid app.`);
    }
    appIds.add(app.id);
    appRoutes.add(app.route);
  }

  if (catalog.module.status === "source-required" && typeof catalog.module.blocker !== "string") {
    throw new Error(`Catalog "${expectedId}" must explain why its source is required.`);
  }

  return catalog;
}

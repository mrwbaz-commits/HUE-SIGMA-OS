import rawCatalog from "../modules/atomic-catalog.json?raw";

const parsedCatalog = JSON.parse(rawCatalog);

export async function loadCatalog() {
  return Array.isArray(parsedCatalog?.modules) ? parsedCatalog.modules : [];
}

export function validateAtomicCatalog(catalog) {
  return catalog ?? { schemaVersion: 1, modules: [] };
}

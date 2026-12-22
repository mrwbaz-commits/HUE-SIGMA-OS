export async function loadCatalog() {
  return [];
}

export function validateAtomicCatalog(catalog) {
  return catalog ?? { schemaVersion: 1, modules: [] };
}

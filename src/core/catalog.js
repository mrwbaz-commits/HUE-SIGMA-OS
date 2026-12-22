import rawCatalog from "../modules/atomic-catalog.json?raw";
import { getSupabaseClient } from "./supabase.js";

const parsedCatalog = JSON.parse(rawCatalog);

export async function loadCatalog() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return [];
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    return [];
  }

  return Array.isArray(parsedCatalog?.modules) ? parsedCatalog.modules : [];
}

export function validateAtomicCatalog(catalog) {
  return catalog ?? { schemaVersion: 1, modules: [] };
}

import catalogData from "../modules/atomic-catalog.json";
import { getSupabaseClient } from "./supabase.js";

export async function loadCatalog() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return [];
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    return [];
  }

  return Array.isArray(catalogData?.modules) ? catalogData.modules : [];
}

export function validateAtomicCatalog(catalog) {
  return catalog ?? { schemaVersion: 1, modules: [] };
}

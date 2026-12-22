import rawCatalog from "../modules/atomic-catalog.json?raw";
import { SupabaseClient } from "./supabase.js";

const parsedCatalog = JSON.parse(rawCatalog);

export async function loadCatalog() {
  const url = import.meta.env?.VITE_SUPABASE_URL;
  const anonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return [];
  }

  const client = new SupabaseClient({ url, anonKey });
  const { data } = await client.getSession();
  if (!data?.session) {
    return [];
  }

  return Array.isArray(parsedCatalog?.modules) ? parsedCatalog.modules : [];
}

export function validateAtomicCatalog(catalog) {
  return catalog ?? { schemaVersion: 1, modules: [] };
}

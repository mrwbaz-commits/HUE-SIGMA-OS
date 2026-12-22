import catalogData from "../modules/atomic-catalog.json";
import { getSupabaseClient } from "./supabase.js";

export async function loadCatalog() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return [];
  }

  // التحقق من تسجيل الدخول: لا تظهر وحدات قمرة القيادة إلا بعد المصادقة
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    return [];
  }

  // تثبيت وصلاحية المالك الحصري لأول حساب مسجل (mrwbaz@gmail.com)
  const { data: isOwner } = await supabase.rpc("claim_initial_cockpit_owner");
  if (!isOwner) {
    return [];
  }

  return Array.isArray(catalogData?.modules) ? catalogData.modules : [];
}

export function validateAtomicCatalog(catalog) {
  return catalog ?? { schemaVersion: 1, modules: [] };
}

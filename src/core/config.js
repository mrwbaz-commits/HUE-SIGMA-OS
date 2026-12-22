export function createConfig(env = {}) {
  return Object.freeze({
    supabaseUrl: env.VITE_SUPABASE_URL ?? "",
    supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY ?? "",
  });
}

export const config = createConfig({
  ...(globalThis.__HUE_SIGMA_ENV__ ?? {}),
  ...(import.meta.env ?? {}),
});

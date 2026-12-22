export function createConfig(env = {}) {
  return Object.freeze({
    supabaseUrl: env.VITE_SUPABASE_URL ?? "",
    supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY ?? "",
  });
}

export const config = createConfig({
  ...(import.meta.env ?? {}),
  ...(globalThis.__HUE_SIGMA_ENV__ ?? {}),
});

import { createClient } from "@supabase/supabase-js";

export class SupabaseClient {
  constructor({ url, anonKey, fetcher = fetch }) {
    this.url = url?.replace(/\/+$/, "") ?? "";
    this.anonKey = anonKey ?? "";
    this.fetcher = fetcher;
    this.configured = Boolean(url && anonKey);
    this.client = this.configured
      ? createClient(this.url, this.anonKey, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          persistSession: true,
        },
        global: { fetch: fetcher },
      })
      : null;
  }

  async getSession() {
    if (!this.client) throw new Error("Supabase is not configured.");
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    return data.session;
  }

  async signIn(email, password) {
    if (!this.client) throw new Error("Supabase is not configured.");
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.session;
  }

  async signOut() {
    if (!this.client) throw new Error("Supabase is not configured.");
    const { error } = await this.client.auth.signOut();
    if (error) throw error;
  }

  async getPermissions() {
    if (!this.client) throw new Error("Supabase is not configured.");
    const { data, error } = await this.client.rpc("my_atomic_permissions");
    if (error) throw error;
    if (!Array.isArray(data) || data.some((item) => typeof item !== "string")) {
      throw new Error("Supabase returned an invalid permission response.");
    }
    return data;
  }

  async select(table, columns) {
    if (!this.client) throw new Error("Supabase is not configured.");
    const { data, error } = await this.client
      .from(table)
      .select(columns)
      .order("created_at", { ascending: false });
    if (error) throw error;
    if (!Array.isArray(data)) {
      throw new Error(`Supabase returned an invalid ${table} response.`);
    }
    return data;
  }

  async invoke(functionName, body) {
    if (!this.client) throw new Error("Supabase is not configured.");
    const { data, error } = await this.client.functions.invoke(functionName, { body });
    if (error) throw error;
    return data;
  }

  async checkConnection() {
    if (!this.client) throw new Error("Supabase is not configured.");
    let response;
    try {
      response = await this.fetcher(`${this.url}/auth/v1/health`, {
        headers: {
          apikey: this.anonKey,
          Authorization: `Bearer ${this.anonKey}`,
        },
        signal: AbortSignal.timeout(8_000),
      });
    } catch (error) {
      throw new Error(`Supabase could not be reached: ${error.message}`);
    }
    if (!response.ok) {
      const error = new Error(`Supabase health check failed (HTTP ${response.status}).`);
      error.name = "SupabaseHealthCheckError";
      throw error;
    }
  }

  onAuthStateChange(callback) {
    if (!this.client) return () => {};
    const { data } = this.client.auth.onAuthStateChange(callback);
    return () => data.subscription.unsubscribe();
  }
}

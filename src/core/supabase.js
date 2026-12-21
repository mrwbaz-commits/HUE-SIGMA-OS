export class SupabaseClient {
  constructor({ url, anonKey, storage = sessionStorage, fetcher = fetch }) {
    this.url = url.replace(/\/+$/, "");
    this.anonKey = anonKey;
    this.storage = storage;
    this.fetcher = fetcher;
    this.sessionKey = "hue-sigma-session";
  }

  get configured() {
    return Boolean(this.url && this.anonKey);
  }

  get session() {
    const raw = this.storage.getItem(this.sessionKey);
    return raw ? JSON.parse(raw) : null;
  }

  async signIn(email, password) {
    const session = await this.request("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email, password },
      authenticated: false,
    });
    return this.storeSession(session);
  }

  async signOut() {
    if (this.session) {
      await this.request("/auth/v1/logout", { method: "POST" });
    }
    this.storage.removeItem(this.sessionKey);
  }

  async getPermissions() {
    const permissions = await this.request("/rest/v1/rpc/my_atomic_permissions", {
      method: "POST",
      body: {},
    });
    if (!Array.isArray(permissions) || permissions.some((item) => typeof item !== "string")) {
      throw new Error("Supabase returned an invalid permission response.");
    }
    return permissions;
  }

  async select(table, query = "") {
    const suffix = query ? `?${query}` : "?select=*";
    const result = await this.request(`/rest/v1/${table}${suffix}`);
    if (!Array.isArray(result)) {
      throw new Error(`Supabase returned an invalid ${table} response.`);
    }
    return result;
  }

  async request(path, { method = "GET", body, authenticated = true } = {}) {
    if (!this.configured) {
      throw new Error("Configure a Supabase URL and anon key before connecting.");
    }

    const session = authenticated ? await this.getValidSession() : null;
    const headers = {
      apikey: this.anonKey,
      "Content-Type": "application/json",
    };
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    } else {
      headers.Authorization = `Bearer ${this.anonKey}`;
    }

    const response = await this.fetcher(`${this.url}${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    let result = null;
    if (text) {
      try {
        result = JSON.parse(text);
      } catch {
        throw new Error(`Supabase returned an unreadable response (${response.status}).`);
      }
    }
    if (!response.ok) {
      const message = result?.msg || result?.message || result?.error_description || result?.error;
      throw new Error(message || `Supabase request failed (${response.status}).`);
    }
    return result;
  }

  async getValidSession() {
    const session = this.session;
    if (
      session?.refresh_token
      && Number.isFinite(session.expires_at)
      && session.expires_at <= Math.floor(Date.now() / 1000) + 60
    ) {
      const refreshed = await this.request("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        body: { refresh_token: session.refresh_token },
        authenticated: false,
      });
      return this.storeSession(refreshed);
    }
    return session;
  }

  storeSession(session) {
    if (Number.isFinite(session.expires_in)) {
      session.expires_at = Math.floor(Date.now() / 1000) + session.expires_in;
    }
    this.storage.setItem(this.sessionKey, JSON.stringify(session));
    return session;
  }
}

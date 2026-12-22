import test from "node:test";
import assert from "node:assert/strict";
import { SupabaseClient } from "../src/core/supabase.js";

test("Supabase client uses the official SDK and starts without public credentials", () => {
  const client = new SupabaseClient({ url: "", anonKey: "" });
  assert.equal(client.configured, false);
  assert.equal(client.client, null);
});

test("Supabase connection check uses the configured client and reports unreachable APIs", async () => {
  let requestUrl = "";
  const connected = new SupabaseClient({
    url: "https://project.supabase.co",
    anonKey: "public-anon-key",
    fetcher: async (url) => {
      requestUrl = String(url);
      return new Response("[]", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  await connected.checkConnection();
  assert.match(requestUrl, /\/auth\/v1\/health/);

  const rejected = new SupabaseClient({
    url: "https://project.supabase.co",
    anonKey: "public-anon-key",
    fetcher: async () => new Response(
      JSON.stringify({ code: "PGRST301", message: "Unauthorized" }),
      { status: 401, headers: { "Content-Type": "application/json" } },
    ),
  });
  await assert.rejects(rejected.checkConnection(), /HTTP 401/);

  const offline = new SupabaseClient({
    url: "https://project.supabase.co",
    anonKey: "public-anon-key",
    fetcher: async () => {
      throw new TypeError("fetch failed");
    },
  });
  await assert.rejects(offline.checkConnection(), /could not be reached: fetch failed/);
});

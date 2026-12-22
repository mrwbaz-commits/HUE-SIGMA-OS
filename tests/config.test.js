import test from "node:test";
import assert from "node:assert/strict";
import { createConfig } from "../src/core/config.js";

test("Supabase config reads only the Vite public environment variables", () => {
  assert.deepEqual(createConfig({
    VITE_SUPABASE_URL: "https://project.supabase.co",
    VITE_SUPABASE_ANON_KEY: "public-anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "must-not-be-used",
  }), {
    supabaseUrl: "https://project.supabase.co",
    supabaseAnonKey: "public-anon-key",
  });
  assert.deepEqual(createConfig(), { supabaseUrl: "", supabaseAnonKey: "" });
});

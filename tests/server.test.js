import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../scripts/serve.mjs";

test("runtime server exposes only public Vite settings and blocks hidden files", async () => {
  const server = createAppServer({
    root: process.cwd(),
    env: {
      VITE_SUPABASE_URL: "https://project.supabase.co",
      VITE_SUPABASE_ANON_KEY: "public-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "server-only-secret",
    },
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const runtimeResponse = await fetch(`${baseUrl}/runtime-env.js`);
    const runtimeCode = await runtimeResponse.text();
    assert.equal(runtimeResponse.status, 200);
    assert.match(runtimeCode, /VITE_SUPABASE_URL/);
    assert.match(runtimeCode, /public-anon-key/);
    assert.doesNotMatch(runtimeCode, /server-only-secret/);

    assert.equal((await fetch(`${baseUrl}/`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/.git/config`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/runtime-env.js`, { method: "POST" })).status, 405);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

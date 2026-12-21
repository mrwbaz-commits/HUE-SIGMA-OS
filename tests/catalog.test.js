import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateModuleCatalog } from "../src/core/catalog.js";

const manifest = JSON.parse(await readFile(
  new URL("../src/modules/manifest.json", import.meta.url),
  "utf8",
));

test("every declared module has a valid atomic catalog", async () => {
  const ids = new Set();
  const permissions = new Set();
  const routes = new Set();
  for (const entry of manifest.modules) {
    assert.equal(ids.has(entry.id), false, `duplicate module id: ${entry.id}`);
    ids.add(entry.id);
    const catalog = JSON.parse(await readFile(
      new URL(`../src/modules/${entry.catalog}`, import.meta.url),
      "utf8",
    ));
    assert.doesNotThrow(() => validateModuleCatalog(catalog, entry.id));
    assert.equal(catalog.module.status, "available", `${entry.id} must not be a placeholder`);
    assert.ok(catalog.apps.length > 0, `${entry.id} must declare a working app`);
    assert.ok(catalog.apps.every((app) => app.status === "available"), `${entry.id} has unavailable apps`);
    for (const app of catalog.apps) {
      assert.equal(routes.has(app.route), false, `duplicate app route: ${app.route}`);
      routes.add(app.route);
      if (app.status === "available") permissions.add(app.permission);
    }
  }

  const migration = await readFile(
    new URL("../supabase/migrations/202612210001_atomic_access_and_billing.sql", import.meta.url),
    "utf8",
  );
  for (const permission of permissions) {
    assert.match(migration, new RegExp(`'${permission.replaceAll(".", "\\.")}'`));
  }
});

test("catalog rejects duplicate and malformed app entries", () => {
  const invalid = {
    schemaVersion: 1,
    module: { id: "workspace", name: "Workspace", status: "available" },
    apps: [
      { id: "overview", name: "Overview", description: "", permission: "workspace.overview.read", status: "available" },
      { id: "overview", name: "Duplicate", description: "", permission: "workspace.overview.read", status: "available" },
    ],
  };
  assert.throws(() => validateModuleCatalog(invalid, "workspace"), /invalid app/);
});

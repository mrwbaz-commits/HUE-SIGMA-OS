import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadCatalog, validateAtomicCatalog } from "../src/core/catalog.js";

const catalogUrl = new URL("../src/modules/atomic-catalog.json", import.meta.url);
const catalog = JSON.parse(await readFile(catalogUrl, "utf8"));

test("the canonical catalog contains unique module routes and migrated permissions", async () => {
  assert.doesNotThrow(() => validateAtomicCatalog(catalog));
  assert.equal(catalog.modules.length, 9);

  const permissions = new Set(
    catalog.modules.flatMap((module) => module.apps)
      .map((app) => app.permission)
      .filter(Boolean),
  );
  const migration = await readFile(
    new URL("../supabase/migrations/202612210001_atomic_access_and_billing.sql", import.meta.url),
    "utf8",
  );
  const schema = await readFile(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  for (const permission of permissions) {
    assert.match(migration, new RegExp(`'${permission.replaceAll(".", "\\.")}'`));
    assert.match(schema, new RegExp(`'${permission.replaceAll(".", "\\.")}'`));
  }
});

test("unified schema covers RBAC, billing, and the extracted domain tables under RLS", async () => {
  const schema = await readFile(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  const tables = [...schema.matchAll(/create table if not exists public\.([a-z0-9_]+)/gi)]
    .map(([, table]) => table);
  assert.ok(tables.length > 20);
  assert.equal(new Set(tables).size, tables.length, "table names must be unique");
  for (const table of [
    "atomic_roles",
    "atomic_role_permissions",
    "packages",
    "subscriptions",
    "robots",
    "field_telemetry",
    "accounting_ledger",
    "miro_erp_snapshots",
    "huesigma_pages",
    "huesigma_messenger_messages",
    "huesigma_live_rooms",
    "huesigma_media_items",
    "trade_cost_calculations",
  ]) {
    assert.ok(tables.includes(table), `missing ${table}`);
  }
  for (const table of tables) {
    assert.match(schema, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
  assert.doesNotMatch(schema, /member\.(?:group_id|chat_id)\s*=\s*(?:group_id|chat_id)\b/i);
});

test("catalog loader reads the single catalog and returns its modules", async () => {
  let requests = 0;
  const modules = await loadCatalog(async (url) => {
    requests += 1;
    assert.equal(url, "./src/modules/atomic-catalog.json");
    return { ok: true, json: async () => catalog };
  });
  assert.equal(requests, 1);
  assert.deepEqual(modules, catalog.modules);
});

test("catalog rejects duplicate IDs, routes, permissions, and incomplete sources", () => {
  const duplicateModule = structuredClone(catalog);
  duplicateModule.modules[1].id = duplicateModule.modules[0].id;
  assert.throws(() => validateAtomicCatalog(duplicateModule), /invalid module/);

  const duplicateRoute = structuredClone(catalog);
  duplicateRoute.modules[1].apps[0].route = "overview";
  assert.throws(() => validateAtomicCatalog(duplicateRoute), /duplicate app/);

  const duplicatePermission = structuredClone(catalog);
  duplicatePermission.modules[1].apps[1].permission = "billing.packages.read";
  assert.throws(() => validateAtomicCatalog(duplicatePermission), /assigned more than once/);

  const incompleteModule = structuredClone(catalog);
  incompleteModule.modules[2].status = "source-required";
  assert.throws(() => validateAtomicCatalog(incompleteModule), /must explain/);
});

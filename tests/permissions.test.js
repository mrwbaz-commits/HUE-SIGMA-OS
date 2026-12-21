import test from "node:test";
import assert from "node:assert/strict";
import { hasPermission } from "../src/core/permissions.js";

test("permission checks deny by default and require an exact grant", () => {
  assert.equal(hasPermission(null, "billing.packages.read"), false);
  assert.equal(hasPermission([], "billing.packages.read"), false);
  assert.equal(hasPermission(["billing.packages.read"], "billing.packages.read"), true);
  assert.equal(hasPermission(["billing.packages.read"], "billing.packages.manage"), false);
});

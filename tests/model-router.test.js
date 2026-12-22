import test from "node:test";
import assert from "node:assert/strict";
import { ModelRouter } from "../src/core/ai/model-router.js";

test("router chooses the first configured compatible provider and invokes it once", async () => {
  const calls = [];
  const router = new ModelRouter({ providerOrder: ["preferred", "secondary"] });
  router.registerProvider({
    id: "secondary",
    models: [{ id: "text-model", capabilities: ["text"] }],
    complete: async (request) => {
      calls.push(["secondary", request]);
      return "response";
    },
  });
  router.registerProvider({
    id: "preferred",
    models: [{ id: "vision-model", capabilities: ["text", "vision"] }],
    complete: async (request) => {
      calls.push(["preferred", request]);
      return "selected";
    },
  });

  const result = await router.complete({
    capability: "vision",
    messages: [{ role: "user", content: "an image payload" }],
  });
  assert.equal(result.provider, "preferred");
  assert.equal(result.model, "vision-model");
  assert.equal(result.result, "selected");
  assert.equal(calls.length, 1);
});

test("router reports absent provider/model capability instead of returning a fallback", () => {
  const router = new ModelRouter();
  assert.throws(() => router.route(), /No configured provider/);
  assert.throws(() => router.registerProvider({
    id: "duplicate",
    models: [],
    complete: async () => "",
  }).registerProvider({
    id: "duplicate",
    models: [],
    complete: async () => "",
  }), /unique id/);
});

test("router validates messages and honors explicit provider restrictions", async () => {
  const router = new ModelRouter();
  router.registerProvider({
    id: "text",
    models: [{ id: "model-a", capabilities: ["text"] }],
    complete: async () => "ok",
  });
  assert.throws(() => router.route({ provider: "missing" }), /No configured provider/);
  await assert.rejects(() => router.complete({ messages: [] }), /message list/);
});

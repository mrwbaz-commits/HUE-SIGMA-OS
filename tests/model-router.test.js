import test from "node:test";
import assert from "node:assert/strict";
import { ModelRouter } from "../src/core/ai/model-router.js";
import {
  classifyAiTask,
  orderProviders,
} from "../supabase/functions/_shared/ai-routing.js";

test("shared AI routing classifies prompts and stably orders configured providers", () => {
  assert.equal(classifyAiTask("Explain this molecule"), "science");
  assert.equal(classifyAiTask("Debug this API"), "coding");
  assert.equal(classifyAiTask("Summarize this document"), "general");
  assert.throws(() => classifyAiTask(null), /string prompt/);

  const candidates = [
    { id: "xai" },
    { id: "openai" },
    { id: "unlisted" },
    { id: "gemini" },
  ];
  assert.deepEqual(orderProviders(candidates, "science").map(({ id }) => id), [
    "gemini",
    "openai",
    "xai",
    "unlisted",
  ]);
  assert.deepEqual(candidates.map(({ id }) => id), ["xai", "openai", "unlisted", "gemini"]);
});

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

test("router accepts provider-qualified model identifiers", async () => {
  const router = new ModelRouter();
  router.registerProvider({
    id: "openai",
    models: [{ id: "openai/gpt-4.1", capabilities: ["text"] }],
    complete: async () => "ok",
  });
  const result = await router.complete({
    provider: "openai",
    model: "openai/gpt-4.1",
    capability: "text",
    messages: [{ role: "user", content: "hello" }],
  });
  assert.equal(result.model, "openai/gpt-4.1");
});

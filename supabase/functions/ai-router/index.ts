import { ModelRouter } from "../../../src/core/ai/model-router.js";
import { classifyAiTask, orderProviders } from "../_shared/ai-routing.js";

type ProviderId = "gemini" | "openai" | "anthropic" | "deepseek" | "xai";

interface Provider {
  id: ProviderId;
  key: string;
  model: string;
  baseUrl: string;
}

interface ProviderResult {
  provider: ProviderId;
  model: string;
  text: string;
}

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

function getProviders(): Provider[] {
  const definitions: Array<[ProviderId, string, string, string]> = [
    ["gemini", "AI_ROUTER_GEMINI_API_KEY", "AI_ROUTER_GEMINI_MODEL", "https://generativelanguage.googleapis.com/v1beta"],
    ["openai", "AI_ROUTER_OPENAI_API_KEY", "AI_ROUTER_OPENAI_MODEL", "https://api.openai.com/v1"],
    ["anthropic", "AI_ROUTER_ANTHROPIC_API_KEY", "AI_ROUTER_ANTHROPIC_MODEL", "https://api.anthropic.com/v1"],
    ["deepseek", "AI_ROUTER_DEEPSEEK_API_KEY", "AI_ROUTER_DEEPSEEK_MODEL", "https://api.deepseek.com/v1"],
    ["xai", "AI_ROUTER_XAI_API_KEY", "AI_ROUTER_XAI_MODEL", "https://api.x.ai/v1"],
  ];
  const fallbackModels: Record<ProviderId, string> = {
    gemini: "gemini-2.5-flash",
    openai: "gpt-4o-mini",
    anthropic: "claude-3-5-haiku-20241022",
    deepseek: "deepseek-chat",
    xai: "grok-3-mini",
  };
  return definitions.flatMap(([id, keyName, modelName, baseUrl]) => {
    const key = Deno.env.get(keyName)?.trim();
    return key ? [{
      id,
      key,
      model: Deno.env.get(modelName)?.trim() || fallbackModels[id],
      baseUrl,
    }] : [];
  });
}

function createModelRouter(providers: Provider[], task: string) {
  const orderedProviders = orderProviders(providers, task);
  const router = new ModelRouter({
    providerOrder: orderedProviders.map((provider) => provider.id),
  });
  for (const provider of orderedProviders) {
    router.registerProvider({
      id: provider.id,
      models: [{ id: provider.model, capabilities: ["text"] }],
      complete: async ({ messages }: { messages: Array<{ content: unknown }> }) => {
        const prompt = messages.at(-1)?.content;
        if (typeof prompt !== "string") {
          throw new Error("AI router requires a text prompt.");
        }
        return callProvider(provider, prompt);
      },
    });
  }
  return { router, providers: orderedProviders };
}

function isProviderResult(value: unknown, expected: Provider): value is ProviderResult {
  return Boolean(
    value
    && typeof value === "object"
    && "provider" in value
    && value.provider === expected.id
    && "model" in value
    && value.model === expected.model
    && "text" in value
    && typeof value.text === "string",
  );
}

async function callRoutedProvider(
  router: InstanceType<typeof ModelRouter>,
  provider: Provider,
  prompt: string,
): Promise<ProviderResult> {
  const response = await router.complete({
    provider: provider.id,
    model: provider.model,
    capability: "text",
    messages: [{ role: "user", content: prompt }],
  });
  if (!isProviderResult(response.result, provider)) {
    throw new Error(`Provider "${provider.id}" returned an invalid response.`);
  }
  return response.result;
}

async function callProvider(provider: Provider, prompt: string, fetcher = fetch): Promise<ProviderResult> {
  const signal = AbortSignal.timeout(45_000);
  let url: string;
  let headers: Record<string, string>;
  let body: Record<string, unknown>;

  if (provider.id === "gemini") {
    url = `${provider.baseUrl}/models/${encodeURIComponent(provider.model)}:generateContent`;
    headers = { "Content-Type": "application/json", "x-goog-api-key": provider.key };
    body = {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 2048 },
    };
  } else if (provider.id === "anthropic") {
    url = `${provider.baseUrl}/messages`;
    headers = {
      "Content-Type": "application/json",
      "x-api-key": provider.key,
      "anthropic-version": "2023-06-01",
    };
    body = {
      model: provider.model,
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }],
    };
  } else {
    url = `${provider.baseUrl}/chat/completions`;
    headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.key}`,
    };
    body = {
      model: provider.model,
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }],
    };
  }

  const response = await fetcher(url, { method: "POST", headers, body: JSON.stringify(body), signal });
  if (!response.ok) {
    throw new Error(`${provider.id} returned HTTP ${response.status}.`);
  }

  const data = await response.json();
  const text = provider.id === "gemini"
    ? data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("")
    : provider.id === "anthropic"
      ? data?.content?.map((part: { text?: string }) => part.text || "").join("")
      : data?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    throw new Error(`${provider.id} returned no text content.`);
  }
  return { provider: provider.id, model: provider.model, text: text.trim() };
}

async function verifyPermission(authorization: string): Promise<boolean> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) throw new Error("Supabase function environment is incomplete.");
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/has_atomic_permission`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: authorization,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ requested_permission: "ai.routing.use" }),
  });
  if (!response.ok) throw new Error("Could not verify the AI routing permission.");
  return response.json();
}

Deno.serve(async (request: Request) => {
  const headers = corsHeaders(request.headers.get("origin"));
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed." }, { status: 405, headers });
  }
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return Response.json({ error: "A signed-in Supabase session is required." }, { status: 401, headers });
  }

  try {
    if (!await verifyPermission(authorization)) {
      return Response.json({ error: "Missing permission: ai.routing.use." }, { status: 403, headers });
    }

    let requestBody: Record<string, unknown>;
    try {
      requestBody = await request.json();
    } catch {
      return Response.json({ error: "Request body must be valid JSON." }, { status: 400, headers });
    }
    if (!requestBody || typeof requestBody !== "object" || Array.isArray(requestBody)) {
      return Response.json({ error: "Request body must be a JSON object." }, { status: 400, headers });
    }
    const prompt = typeof requestBody.prompt === "string" ? requestBody.prompt.trim() : "";
    if (!prompt || prompt.length > 12_000) {
      return Response.json({ error: "Prompt must contain between 1 and 12,000 characters." }, { status: 400, headers });
    }

    const task = classifyAiTask(prompt);
    const { router, providers } = createModelRouter(getProviders(), task);
    if (providers.length === 0) {
      return Response.json({ error: "No AI provider is configured in Supabase function secrets." }, { status: 503, headers });
    }

    let fusionErrors: string[] = [];
    let fusionAttempted = false;
    if (requestBody.fusion === true && providers.length > 1) {
      fusionAttempted = true;
      const results = await Promise.allSettled(
        providers.slice(0, 3).map((provider) => callRoutedProvider(router, provider, prompt)),
      );
      const successes = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      const failures = results.flatMap((result) => result.status === "rejected"
        ? [result.reason instanceof Error ? result.reason.message : "Provider request failed."]
        : []);
      fusionErrors = failures;
      if (successes.length >= 2) {
        try {
          const leadProvider = providers.find((provider) => provider.id === successes[0].provider)!;
          const synthesis = await callRoutedProvider(
            router,
            leadProvider,
            `Synthesize the useful, non-contradictory points in these independent drafts. Preserve uncertainty and do not invent facts.\n\n${successes.map((item, index) => `Draft ${index + 1} (${item.provider}/${item.model}):\n${item.text.slice(0, 6000)}`).join("\n\n")}\n\nOriginal request:\n${prompt}`,
          );
          return Response.json({
            ...synthesis,
            task,
            contributors: successes.map((item) => item.provider),
            fusionRequested: true,
            fusionApplied: true,
          }, { headers });
        } catch (error) {
          return Response.json({
            ...successes[0],
            task,
            contributors: successes.map((item) => item.provider),
            fusionRequested: true,
            fusionApplied: false,
            fusionWarning: error instanceof Error ? error.message : "Synthesis request failed.",
          }, { headers });
        }
      }
      if (successes.length === 1) {
        return Response.json({
          ...successes[0],
          task,
          contributors: [successes[0].provider],
          fusionRequested: true,
          fusionApplied: false,
        }, { headers });
      }
      if (providers.length <= 3) {
        return Response.json({ error: `All configured providers failed: ${failures.join(" ")}` }, { status: 502, headers });
      }
    }

    const errors: string[] = fusionErrors;
    for (const provider of providers.slice(fusionAttempted ? 3 : 0)) {
      try {
        return Response.json({ ...await callRoutedProvider(router, provider, prompt), task, contributors: [provider.id] }, { headers });
      } catch (error) {
        errors.push(error instanceof Error ? error.message : `${provider.id} request failed.`);
      }
    }
    return Response.json({ error: `All configured providers failed: ${errors.join(" ")}` }, { status: 502, headers });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "AI routing failed." }, { status: 500, headers });
  }
});

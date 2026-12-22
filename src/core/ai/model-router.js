const identifierPattern = /^[a-z0-9][a-z0-9._-]*$/i;
const modelPattern = /^[a-z0-9][a-z0-9._:/-]*$/i;
const supportedRoles = new Set(["system", "developer", "user", "assistant", "tool"]);
const taskMatchers = [
  ["science", /(science|chemical|chemistry|pharma|molecule|scientific|صيدل|كيمياء|دواء)/i],
  ["coding", /(code|coding|program|debug|api|sql|typescript|برمجة|كود)/i],
];
const providerPriorities = {
  science: ["gemini", "anthropic", "openai", "deepseek", "xai"],
  coding: ["openai", "anthropic", "deepseek", "gemini", "xai"],
  general: ["anthropic", "gemini", "openai", "xai", "deepseek"],
};

export function classifyAiTask(prompt) {
  if (typeof prompt !== "string") {
    throw new TypeError("AI task classification requires a string prompt.");
  }
  for (const [task, pattern] of taskMatchers) {
    if (pattern.test(prompt)) return task;
  }
  return "general";
}

export function orderProviders(providers, task = "general") {
  if (!Array.isArray(providers)) {
    throw new TypeError("Provider candidates must be an array.");
  }
  const priority = providerPriorities[task] ?? providerPriorities.general;
  return providers
    .map((provider, index) => ({ provider, index }))
    .sort((left, right) => {
      const leftRank = priority.indexOf(left.provider.id);
      const rightRank = priority.indexOf(right.provider.id);
      return (leftRank < 0 ? Infinity : leftRank) - (rightRank < 0 ? Infinity : rightRank)
        || left.index - right.index;
    })
    .map(({ provider }) => provider);
}

export class ModelRouter {
  constructor({ providerOrder = [] } = {}) {
    if (!Array.isArray(providerOrder) || providerOrder.some((id) => (
      typeof id !== "string" || !identifierPattern.test(id)
    ))) {
      throw new TypeError("Provider order must contain valid provider ids.");
    }
    this.providerOrder = [...providerOrder];
    this.providers = new Map();
  }

  registerProvider(adapter) {
    if (
      !adapter
      || typeof adapter.id !== "string"
      || !identifierPattern.test(adapter.id)
      || typeof adapter.complete !== "function"
      || !Array.isArray(adapter.models)
      || this.providers.has(adapter.id)
    ) {
      throw new TypeError("Provider adapter must have a unique id, model list, and complete function.");
    }

    const modelIds = new Set();
    const models = adapter.models.map((model) => {
      if (
        !model
        || typeof model.id !== "string"
        || !modelPattern.test(model.id)
        || !Array.isArray(model.capabilities)
        || model.capabilities.length === 0
        || model.capabilities.some((capability) => typeof capability !== "string" || !identifierPattern.test(capability))
        || modelIds.has(model.id)
      ) {
        throw new TypeError(`Provider "${adapter.id}" contains an invalid or duplicate model.`);
      }
      modelIds.add(model.id);
      return Object.freeze({
        id: model.id,
        capabilities: Object.freeze([...new Set(model.capabilities)]),
      });
    });

    this.providers.set(adapter.id, Object.freeze({
      id: adapter.id,
      complete: adapter.complete,
      models: Object.freeze(models),
    }));
    return this;
  }

  route({ provider, model, capability = "text" } = {}) {
    if (provider !== undefined && (typeof provider !== "string" || !identifierPattern.test(provider))) {
      throw new TypeError("Requested provider id is invalid.");
    }
    if (model !== undefined && (typeof model !== "string" || !modelPattern.test(model))) {
      throw new TypeError("Requested model id is invalid.");
    }
    if (typeof capability !== "string" || !identifierPattern.test(capability)) {
      throw new TypeError("Requested capability is invalid.");
    }

    const candidates = [];
    for (const adapter of this.providers.values()) {
      if (provider && adapter.id !== provider) continue;
      for (const candidate of adapter.models) {
        if (model && candidate.id !== model) continue;
        if (candidate.capabilities.includes(capability)) {
          candidates.push({ adapter, model: candidate });
        }
      }
    }

    candidates.sort((left, right) => {
      const leftRank = this.providerOrder.indexOf(left.adapter.id);
      const rightRank = this.providerOrder.indexOf(right.adapter.id);
      return (leftRank < 0 ? Infinity : leftRank) - (rightRank < 0 ? Infinity : rightRank);
    });

    const selected = candidates[0];
    if (!selected) {
      const requested = [provider, model, capability].filter(Boolean).join("/");
      throw new Error(`No configured provider supports the requested route${requested ? ` "${requested}"` : ""}.`);
    }

    return Object.freeze({
      provider: selected.adapter.id,
      model: selected.model.id,
      capability,
      complete: selected.adapter.complete,
    });
  }

  async complete({ messages, provider, model, capability = "text", options = {} } = {}) {
    if (
      !Array.isArray(messages)
      || messages.length === 0
      || messages.some((message) => (
        !message
        || !supportedRoles.has(message.role)
        || message.content === undefined
        || message.content === null
      ))
    ) {
      throw new TypeError("A non-empty message list with supported roles and content is required.");
    }
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("Provider options must be an object.");
    }

    const route = this.route({ provider, model, capability });
    const result = await route.complete({
      model: route.model,
      messages,
      capability: route.capability,
      options,
    });
    return { provider: route.provider, model: route.model, result };
  }
}

export function classifyAiTask(prompt) {
  const text = prompt.toLowerCase();
  if (/(science|chemical|chemistry|pharma|molecule|scientific|صيدل|كيمياء|دواء)/i.test(text)) return "science";
  if (/(code|coding|program|debug|api|sql|typescript|برمجة|كود)/i.test(text)) return "coding";
  return "general";
}

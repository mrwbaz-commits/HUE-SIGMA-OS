# HUE-SIGMA-OS

HUE-SIGMA-OS is a modular application shell with a data-driven atomic catalog,
fail-closed permission checks, and Supabase-backed package and subscription
records.

## Run locally

Install dependencies and run the Vite development server:

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Create a production bundle with `npm run build`.
Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are read by the browser;
never expose a service-role key.

## Connect Supabase

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the environment before
starting Vite or building. The app uses `@supabase/supabase-js` for auth,
PostgREST, RPC, and Edge Function calls. The header reports live API reachability
and auth state. Apply `supabase/schema.sql` to a new Supabase project before
using the database-backed workspaces. Access is denied unless the signed-in user
has the required atomic permission; assign initial roles through a trusted
administrative process.

## Workspaces and data integrity

`src/modules/atomic-catalog.json` is the single source of truth for module
metadata, navigation routes, workspace views, and atomic permissions. It has no
configured module or app cap. Available workspaces include multi-provider AI
routing, unit costing, landed-cost calculations, live PubChem molecular
properties and 3D structures, safe SVG inspection, local media and subtitle
tools, and session-only theme/language controls. Calculators use user-supplied
values; no seed records are bundled. Molecular data is fetched from NCBI
PubChem and linked to its source record.

The AI router is a Supabase Edge Function with provider selection, fallback,
and optional multi-provider response fusion. Deploy it after applying the
unified schema and assigning `ai.routing.use` to intended roles. Provider keys must
be stored as Supabase function secrets, never in browser config:

```sh
supabase functions deploy ai-router
supabase secrets set AI_ROUTER_GEMINI_API_KEY=... AI_ROUTER_OPENAI_API_KEY=...
```

Optional model overrides are `AI_ROUTER_GEMINI_MODEL`,
`AI_ROUTER_OPENAI_MODEL`, `AI_ROUTER_ANTHROPIC_MODEL`,
`AI_ROUTER_DEEPSEEK_MODEL`, and `AI_ROUTER_XAI_MODEL`. Configure the matching
`AI_ROUTER_*_API_KEY` secret to enable each provider. Prompts are sent to the
selected provider(s); fusion can make additional provider calls.

The schema includes permission-protected agriculture telemetry/fleet records,
MIRO ERP persistence, media-network publishing/messaging records, and
user-owned landed-cost calculations. Tables are empty after installation;
workspaces require real Supabase records and do not display fabricated demos.
Local calculators and media previews do not upload or persist user input. The
theme and translation core supports registered tokens and catalogs; the visible
language control currently changes English/Arabic document direction but does
not translate all workspace copy.

## Read-only source assessment

All 23 repositories visible to `READONLY_REPOS_TOKEN` (17 private, 6 public)
were shallow-cloned for read-only inspection under `/tmp/readonly-repos`; the
clones remain unchanged. The agriculture, ERP, and digital-media schema
contracts were reconciled into `supabase/schema.sql`; source-provided demo
records, embedded owner rules, provider credentials, and unverified
simulation/clinical claims were not imported. The schema keeps provider keys
in Supabase Edge Function secrets and uses atomic permissions or row ownership
for data access. This change does not yet port the complete React portal suites
or the agriculture 3D control surface; those source applications depend on
large feature-specific stacks and include simulated data that must be replaced
with verified live sources before integration.

Run the checks with:

```sh
npm test
```

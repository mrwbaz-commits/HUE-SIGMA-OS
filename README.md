# HUE-SIGMA-OS

HUE-SIGMA-OS is a modular application shell with a data-driven atomic catalog,
fail-closed permission checks, and Supabase-backed package and subscription
records.

## Run locally

Serve the workspace over HTTP (ES modules do not load from `file://`):

```sh
npm run dev
```

Open <http://localhost:4173>. The dependency-free server only exposes the two
public Supabase Vite variables to the browser. No service-role key or demo
records are bundled.

## Connect Supabase

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the environment before
starting the server or expose them through a Vite build environment. Only the
public anon key belongs in browser code; never expose a service-role key. Apply
the SQL migration in `supabase/migrations/` before
using package and subscription views. Access is denied unless the signed-in
user has the required atomic permission; assign initial roles through a trusted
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
migration and assigning `ai.routing.use` to intended roles. Provider keys must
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

Billing, roles, permissions, and AI routing require a configured Supabase
project. Local calculators and media previews do not upload or persist user
input. The theme and translation core supports registered tokens and catalogs;
the visible language control currently changes English/Arabic document
direction but does not translate all workspace copy.

## Read-only source assessment

Six public repositories were enumerated with `READONLY_REPOS_TOKEN` and
inspected from clones in `/tmp/readonly-repos`; those source clones remain
unchanged. The `NEXORA-_MERO` archive has 3,143 entries, 1,556
backup/snapshot-named entries, and 1,042 groups of byte-identical source files;
it has no repository license and was not copied into this app. It contains
simulation, theme, and translation prototypes, but no verified
parametric reverse-engineering engine.

`antigravity-sdk-python` (Apache-2.0) provides a Gemini-oriented agent runtime
and a local OpenAI-compatible connection, not a general multi-provider router.
`cloudflare-docs` (CC-BY-4.0 documentation, MIT code) contains an AI model
catalog, not a model orchestration engine. `MERO` has a README and GPL-3.0
license; `NEXORA` has no implementation source in the inspected clone.

Run the dependency-free checks with:

```sh
npm test
```

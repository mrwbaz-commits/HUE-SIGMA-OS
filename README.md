# HUE-SIGMA-OS

HUE-SIGMA-OS is a modular application shell with a data-driven atomic catalog,
fail-closed permission checks, and Supabase-backed package and subscription
records.

## Run locally

Serve this directory over HTTP (ES modules do not load from `file://`):

```sh
python3 -m http.server 4173
```

Open <http://localhost:4173>. No demo records or credentials are bundled.

## Connect Supabase

Set `supabaseUrl` and `supabaseAnonKey` in `src/core/config.js` to the project
URL and public anon key. Never put a service-role key in the browser. Apply the
SQL migration in `supabase/migrations/` to the project before using the package
and subscription pages. Access is denied unless the signed-in user has the
required atomic permission; assign initial roles through a trusted
administrative process.

## Workspaces and data integrity

Each module owns an `atomic-catalog.json` file listed in
`src/modules/manifest.json`. Available workspaces include six-element ERP unit
costing, shipment landed-cost calculations, live PubChem molecular properties
and 3D structures, safe inspection of user-supplied SVG files, local media
preview and SRT-to-WebVTT conversion, and session-only theme/language controls.
Calculators use only values entered by the user; no seed records are bundled.
Molecular data is fetched from NCBI PubChem and linked to its source record.

The AI router is a Supabase Edge Function. Deploy it only after applying the
migration and assigning `ai.routing.use` to the intended role. Provider keys
must be stored as Supabase function secrets, never in browser config:

```sh
supabase functions deploy ai-router
supabase secrets set AI_ROUTER_GEMINI_API_KEY=... AI_ROUTER_OPENAI_API_KEY=...
```

Optional model overrides are `AI_ROUTER_GEMINI_MODEL`,
`AI_ROUTER_OPENAI_MODEL`, `AI_ROUTER_ANTHROPIC_MODEL`,
`AI_ROUTER_DEEPSEEK_MODEL`, and `AI_ROUTER_XAI_MODEL`. Configure the matching
`AI_ROUTER_*_API_KEY` secret to enable each provider. Prompts are sent to the
selected provider(s); fusion can make additional provider calls.

Workspace permissions are registered by the migration and remain denied until
granted through a trusted administrative process. Billing, permissions, and
AI routing require a configured Supabase project. Local calculators and media
preview do not upload or persist the user's input.

Run the dependency-free checks with:

```sh
npm test
```

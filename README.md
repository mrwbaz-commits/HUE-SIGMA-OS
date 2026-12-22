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

## Module catalog

`src/modules/atomic-catalog.json` is the single source of truth for modules,
navigation routes, views, and atomic permissions. It has no configured module
or app cap. Modules without verified implementation sources are listed as
`source-required`; the shell does not pretend those workflows are available.

The core includes provider-neutral AI routing contracts, a balanced
minor-unit journal invariant, and extensible theme and translation engines.
These are foundations, not replacements for missing provider adapters, ERP
workflows, validated scientific solvers, parametric CAD, or reviewed language
packs. The legacy archive was not imported: its snapshot-heavy contents include
substantial exact duplication and no repository license.

## Read-only source assessment

The six repositories accessible under `mrwbaz-commits` were inspected from
clones in `/tmp/readonly-repos`; no source checkout was modified. `MERO` contains
only a README and GPL-3.0 license, `NEXORA` and `HUE-SIGMA-OS` contain only
README files in the clones, and `NEXORA-_MERO` contains a ZIP archive without a
repository license. That archive has 3,143 entries, 1,556 backup/snapshot-named
entries, and 1,042 groups of byte-identical source files. It contains prototype
simulation, theme, and translation files, but no verified multi-provider
agriculture router, double-entry ERP, or parametric reverse-engineering engine.

`antigravity-sdk-python` (Apache-2.0) provides a Gemini-oriented agent runtime
and a local OpenAI-compatible connection; it is not the requested general
multi-provider router. `cloudflare-docs` (CC-BY-4.0 documentation, MIT code)
contains an AI model catalog, not a model orchestration engine. These projects
were not copied into this app.

Run the dependency-free checks with:

```sh
npm test
```

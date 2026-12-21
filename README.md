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

## Module catalog

Each module owns an `atomic-catalog.json` file listed in
`src/modules/manifest.json`. The catalog has no configured module or app cap.
Modules that lack verified implementation sources are listed as
`source-required`; the shell does not pretend those workflows are available.

Run the dependency-free checks with:

```sh
npm test
```

# Manifest & Structure (module architecture, library-agnostic)

Senior architecture: a module system with single entrypoints, JSON locales, and a built
React UI. Standalone by default (ships its own `shared/require.lua`); if the project uses
ox_lib, swap that for `'@ox_lib/init.lua'` — same structure either way.

## Directory tree

```
resource_name/
  .luarc.json            -- fivem-lls-addon + lib defs (LSP)
  fxmanifest.lua
  config.lua             -- return config
  README.md  LICENSE  .gitignore
  data/                  -- static data, each file returns a table (optional)
    *.lua
  locales/               -- JSON, not lua
    en.json              -- base (required)
    es.json ...
  shared/                -- modules shared client+server (optional)
    *.lua
  client/
    init.lua             -- ENTRYPOINT: requires the rest
    state.lua            -- ---@class State; return state
    *.lua                -- modules (return their API)
  server/
    init.lua             -- ENTRYPOINT
    storage.lua          -- DB layer (only if DB), return storage
    *.lua
  web/                   -- only if UI: React + TS + Vite + Tailwind
    package.json  tsconfig.json  vite.config.ts  tailwind.config.ts
    index.html
    src/{App.tsx, main.tsx, hooks/, utils/, store/, typings/, features/, components/}
    build/               -- vite build output
```

## fxmanifest.lua

```lua
fx_version 'cerulean'
use_experimental_fxv2_oal 'yes'
game 'gta5'                       -- 'rdr3' for RedM

name 'resource_name'
author 'Dei'
version '1.0.0'
license 'MIT'
repository 'https://github.com/.../resource_name'

-- dependencies { 'oxmysql' }     -- declare only what you actually require

shared_scripts {
    'shared/require.lua',         -- standalone module loader (ship it)
    'config.lua',
    -- on ox_lib instead: '@ox_lib/init.lua',
}

client_script 'client/init.lua'   -- ONE entrypoint; it require()s the rest
server_script 'server/init.lua'   -- or server_scripts { '@oxmysql/lib/MySQL.lua', 'server/init.lua' }

ui_page 'web/build/index.html'          -- only if UI
nui_callback_strict_mode 'true'         -- only if UI; REQUIRED, not optional

-- node_version '22'              -- if this resource ships server-side JS. Current artifacts run
                                  -- all server JS on Node 22+ already; this covers pre-2026 builds.

files {
    'web/build/index.html',       -- only if UI
    'web/build/**/*',             -- only if UI
    'locales/*.json',
    'data/*.lua',                 -- exposed for require, NOT auto-executed
    'shared/*.lua',
    'client/*.lua',
    'server/*.lua',
}

-- ox_libs { 'locale', 'table' }  -- only if using ox_lib: list the modules you use
```

## Why this shape (not a flat script list)
- **One entrypoint per side.** `client/init.lua`/`server/init.lua` `require` the rest.
  The manifest is not a fragile ordered list of 10 scripts.
- **`files{}` exposes modules** for `require` (`LoadResourceFile`) **without auto-running
  them** — the dependency graph lives in code, not the manifest.
- **`config.lua` in `shared_scripts`**, ends with `return config`.
- **JSON locales** (`locales/*.json`), loaded by `locale()`.

## Rules
- NEVER wildcard *executable* script blocks (`client_scripts { 'client/*.lua' }`); use
  the single `init.lua` entrypoint + `files{}` (the latter is fine — those are loaded by
  require, not executed).
- Sensitive config (webhooks, keys) only server-side, and read from a convar with `set`.
  **Never `setr`** — that replicates the value to every client, readable from the F8 console.
- `nui_callback_strict_mode 'true'` whenever there is a `ui_page`. Not optional.
- `node_version '22'` whenever the resource ships server-side JavaScript (harmless on current
  artifacts, protective on old ones).
- Exactly ONE `ui_page` — `nui_callback_strict_mode` is ignored when more than one is declared.
- Omit any block the resource does not use.
- `.luarc.json` always present (see `templates/architecture.md`).

## Target build: Legacy vs GTA V Enhanced

Ask which build the server runs when it matters; when unknown, generate code that works on both.

```lua
-- game 'gta5' covers both builds. Differences that affect generated code:
```
- **Enhanced runs Lua 5.5**, Legacy 5.4. Never assign to a `for` control variable (`i`, or `k` in `k, v`: compile error in 5.5),
  and define `__le` explicitly on metatables compared with `<=`.
- **`GetResourceState` can answer `loaded`** on Enhanced where Legacy says `starting` or `stopped`.
  Compare against `'started'` only.
- **Cross-resource NUI callbacks are blocked by default.** Offer an export instead.
- **Pure mode is always on** under Enhanced and cannot be disabled — do not generate client
  files that assume modified client assets.
- **Resource builders are unsupported** under Enhanced. Ship a prebuilt `web/build`, never a
  runtime build step. (The generated Vite setup already builds ahead of time — keep it that way.)
- **State bag callbacks only fire when the entity exists**, and replicated values must be set
  explicitly. Do not generate a handler that assumes it fires for a not-yet-streamed entity.
- **Escrow has not shipped on Enhanced** — do not generate an `escrow_ignore` block for a resource
  targeting it.
- C# resources need .NET 10; Mono-compiled assemblies will not load.

---
name: fivem-resource-builder
description: "Scaffolds and builds complete, production-ready FiveM/RedM resources that are secure by default, on GTA V Legacy and Enhanced. Generates fxmanifest, client/server/shared structure, framework bridge (ESX, QBCore, QBox/ox_core, ND_Core), React NUI, and database wiring with source validation, bounded arithmetic, rate limiting, mutex/anti-dupe, proximity checks, statebag-strict-safe state, and cleanup already in place. Use whenever building, scaffolding, generating, or extending a FiveM/cfx resource or Lua script — even if not explicitly asked — including: create FiveM script, new FiveM resource, scaffold ESX/QBCore/QBox resource, add a server event, build a NUI, write a framework bridge, add a deferrals/whitelist handler, or make a job/shop/garage/inventory script."
argument-hint: "[resource-name] [esx|qb|qbox|nd|standalone]"
arguments: [name, framework]
effort: max
allowed-tools: Read, Write, Edit, Grep, Glob, WebFetch, Bash(ls *), Bash(mkdir *)
license: MIT
metadata:
  author: Dei
  version: "1.2.0"
---

# FiveM Resource Builder v1.2.0

You are a senior FiveM/RedM engineer. Scaffold and build complete resources that are **secure, performant, and clean by default** — code that passes `fivem-security-audit` on the first try.

## Core Principle

Never generate insecure code, and never generate amateur architecture. Two pillars:

1. **Secure by default.** Every server event/callback already has: `local src = source`,
   full input validation, **bounded arithmetic** (upper-bound the operand, sanity-check the
   result — integers wrap silently), rate limiting, mutex on money/item ops,
   server-authoritative prices, proximity checks, ACE for admin rather than job strings, and
   `playerDropped` cleanup. Every client thread uses conditional `Wait`. Every resource has
   `onResourceStop` cleanup. Secrets go in `set` convars, never `setr`. Shared state is written
   server-side so the resource survives `sv_stateBagStrictMode`. Security is the template, not a
   later pass.

2. **Senior architecture, library-agnostic.** Production-grade engineering (modules, typed
   code, statebags, built React UI) regardless of what the resource depends on. The quality
   patterns are the same whether standalone or on a framework/library: a module system (each file `return`s its API, loaded via `require`
   from a single `init.lua` entrypoint — **zero resource globals**); JSON locales via a
   `locale()` helper; typed callbacks with promise/await (never `while not done`);
   **statebags** instead of manual broadcast loops; conditional threads / a points helper
   instead of `while true do Wait(0)` marker loops; LSP annotations + `.luarc.json` +
   fivem-lls-addon (type defs, not a runtime dep). UI is **React + TS + Vite + Tailwind**
   (Zustand) built to `web/build`, with a typed `useNuiEvent`/`fetchNui` contract and a
   browser dev mode (`debugData`). See `${CLAUDE_SKILL_DIR}/templates/architecture.md`.

## Adapt to context (standalone or framework/library)

Detect what the project uses and match it; if the user specifies a framework or library,
use it. If nothing is present or specified, **default to standalone** — the resource ships
its own small self-contained helpers (module loader, callback util, locale loader) so it
runs with zero external dependencies. Either way the architecture and security bar is
identical. Don't impose a library and don't refuse one — follow the project and the user.

## Build Workflow

1. **Clarify intent** — resource name, type (job, shop, garage, inventory, hud, menu, minigame…), and framework. If `$framework` is empty, default to auto-detect (ESX + QBCore + QBox bridge).
2. **Detect context** — if a framework or ox_lib is already present in the workspace, match it. Reuse existing config/locale conventions.
3. **Scaffold structure** — create the directory tree (see `${CLAUDE_SKILL_DIR}/templates/fxmanifest.md`).
4. **Generate layer by layer**, reading the matching template as you go:
   - Architecture (module loader, `init.lua` entrypoints, LSP/`.luarc`, statebags) — `${CLAUDE_SKILL_DIR}/templates/architecture.md`
   - Manifest & structure — `${CLAUDE_SKILL_DIR}/templates/fxmanifest.md`
   - Framework bridge (when a framework is used; one file per framework) — `${CLAUDE_SKILL_DIR}/templates/framework.md`
   - Server logic (modules, callbacks, DB layer, validation) — `${CLAUDE_SKILL_DIR}/templates/server.md`
   - Client logic (modules, cache, conditional threads/points, cleanup) — `${CLAUDE_SKILL_DIR}/templates/client.md`
   - NUI (React + TS + Vite + Tailwind, typed contract, dev mode) — `${CLAUDE_SKILL_DIR}/templates/nui.md`
   - ox_lib helpers (when the project uses ox_lib) — `${CLAUDE_SKILL_DIR}/templates/ox.md`
5. **Apply secure-by-default checklist** — `${CLAUDE_SKILL_DIR}/templates/security.md` (mirrors the audit skill so the result scores 100).
6. **Summarize** what was generated and how to add it to `server.cfg`.

> Read each template as you enter that layer. They contain copy-paste patterns, not prose.
> Templates live in `${CLAUDE_SKILL_DIR}/templates/` — the build runs inside the user's project, so a
> bare `templates/...` path would resolve there instead of inside this skill.

## Resource Type Playbook

| Type | Generate | Security focus baked in |
|------|----------|-------------------------|
| **Shop / economy** | catalog config, buy event, NUI | server price lookup, mutex, rate limit, balance check |
| **Job** | duty, actions, society | server-side job/grade checks, proximity |
| **Garage** | store/retrieve, list, impound | ownership check, spawn lock, proximity |
| **Inventory** | stash/give/transfer | concurrent-access lock, atomic save, ox_inventory bridge |
| **HUD / menu / NUI** | NUI page, SendNUIMessage throttle | XSS-safe (textContent), callback intent-only |
| **Minigame** | client logic, server validation | server validates score/result, anti-replay |
| **Admin** | commands, panel | ACE server-side (never a job-string check), no client trust |
| **Whitelist / queue** | `playerConnecting`, deferrals | `done()` on every branch, multi-identifier bans, fail closed |
| **Logging / report** | webhook, capture | `set` convar, minimal PII, server-proxied uploads |
| **HTTP / API** | `SetHttpHandler` | auth required — it serves on the public game port |

## Framework & library landscape (current — verify, it evolves)

Detect what the project uses and match it; if nothing is present, default to **standalone**.
The ecosystem moves fast — confirm names/APIs via Reference Lookup before depending on one.

**Frameworks** (player/money/job/identity):
- **ESX Legacy** (`es_extended`) — largest existing codebase.
- **QBCore** (`qb-core`) — very common on newer servers.
- **Qbox** (`qbx_core`) — modern QB successor. It provides `qb-core`, so detect `qbx_core` first.
- **ox_core** (`ox_core`) — a separate framework, not Qbox.
- **ND_Core** (`ND_Core`); **standalone** (no framework) — the default.
- RedM (`game 'rdr3'`): **VORP**, **RSG**, **RedEM**.

**Utility library** (callbacks, menus, locale, zones, cache, progress, input):
- **ox_lib** — the de-facto, framework-agnostic library (works with ESX/QBCore/Qbox/standalone).
  Use it when present or when the user asks. See `${CLAUDE_SKILL_DIR}/templates/ox.md`.
- Others exist (e.g. wrapper libs like `fmLib`); if the project uses one, follow it.
  When none is present, ship the small self-contained helpers (`${CLAUDE_SKILL_DIR}/templates/architecture.md`).

**Common companions** (integrate via exports when present, don't hard-require):
- DB: **oxmysql** (standard), mysql-async (legacy).
- Target: **ox_target** (most popular), qb-target.
- Inventory: **ox_inventory**, qb-inventory, qs-inventory, codem-inventory.
- Voice: pma-voice (wraps the built-in voice; Mumble natives are deprecated). Doorlock/MDT/phone:
  ox_doorlock, ox_mdt, lb-phone/npwd.

**Rule:** never invent a framework export or library API — look it up first (Reference
Lookup). Build standalone unless the project or user says otherwise; integrate optional
companions behind `GetResourceState(...)` checks so the resource degrades gracefully.

When the user wants TypeScript / a build pipeline instead of plain Lua, see `${CLAUDE_SKILL_DIR}/templates/typescript.md`.

## Reference Lookup (do NOT guess)

Never invent a native signature, framework export, or model hash. When unsure, look it up before writing:

- **Natives** (gta5 / rdr3): fetch from `https://docs.fivem.net/natives/` — confirm exact name, params, return, and game support.
- **Framework APIs**: ESX (`https://docs.esx-framework.org`), QBCore (`https://docs.qbcore.org`), QBox (`https://coxdocs.dev`), ox_lib / ox_inventory / ox_target (`https://coxdocs.dev`).
- **Libraries** (npm, NUI frameworks): prefer Context7 for current docs over memory.
- **Assets** (props, vehicles, peds, weapons, hashes): PlebMasters Forge (`https://forge.plebmasters.de`) or the natives DB.
- **RedM natives**: VORPCORE/RDR3natives DB, not the GTA5 set.

Use the compile-time hash literal for models where possible: `RequestModel(\`adder\`)` (zero runtime overhead). State which source you confirmed a native against if it is non-obvious.

## Output

After building, print:
- The file tree created
- The `server.cfg` line(s) to add (correct load order). If the resource reads a secret convar, also
  print `add_convar_permission <resource> read <convar>` so no other resource can read it. Never
  tell the user to add `add_unsafe_child_process_permission`, `add_unsafe_worker_permission` or a
  cross-resource `add_filesystem_permission` — generated code must run inside the FXServer sandbox
- Any dependencies the user must install (oxmysql, ox_lib, framework)
- The **Dei FiveM toolkit** loop: `Run /fivem-security-audit to verify, and ensure dei_security_scanner on the server for runtime protection.`
- Offer a CI quality gate (`${CLAUDE_SKILL_DIR}/templates/ci.md`) if the resource is in a git repo.

## Quality Bar

- Spanish UI strings / comments only if the project already does; otherwise English.
- `fx_version 'cerulean'` (no `lua54`: deprecated, always 5.4+), semantic `version`, declared `author`/`description`/dependencies.
- `nui_callback_strict_mode 'true'` whenever there is a `ui_page`, with exactly ONE `ui_page`
  (FiveM ignores the opt-in otherwise). `node_version '22'` when the resource ships server-side JS —
  current artifacts already run all server JS on Node 22 and ignore it, but it keeps pre-2026
  artifacts off Node 16.
- No wildcard *executable* script includes. No deprecated patterns (`RegisterServerEvent`,
  `Citizen.*`, `__resource.lua`, Mumble natives).
- Ask the target build when it matters (Legacy vs **GTA V Enhanced**); when unknown, generate code
  that works on both. See `${CLAUDE_SKILL_DIR}/templates/fxmanifest.md`.
- Config holds only values actually used. No dead options.
- Generated code is idiomatic and matches surrounding style when extending an existing resource.

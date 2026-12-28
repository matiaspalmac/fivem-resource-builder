# Changelog


## [1.2.0] — 2026-12-28

Re-sync with `fivem-security-audit` v1.3.0, which re-verified every platform claim against the
FXServer source. Two of this skill's rules were wrong and one template contradicted its own
checklist.

### Fixed
- **Generated shops could charge without delivering.** The buy skeleton ignored a failed `giveItem`
  after taking the money. It now refunds, in the template and in `sample_shop`.
- **Qbox detection loaded the wrong bridge.** `qbx_core` provides `qb-core`, so it must be tested first.
  Qbox was also mapped to `ox_core`, which is a separate framework.
- **State bag handlers were told to check `replicated`**, which is `true` for server writes too. The
  writer is the 4th argument, `source`.
- NUI template moved to Vite 8 and Zustand 5; the generated set installs and builds with no known advisories.
- The TypeScript manifest was missing `nui_callback_strict_mode`, and its built output was marked
  gitignored although the resource cannot run without it.
- The generated CI ran a third-party action from a moving branch. It is now pinned to a commit.
- `sample_shop` declared a hard `es_extended` dependency while auto-detecting the framework.
- **`source ~= 65535` was prescribed for server-only events.** It is a client-side guard; on the
  server, the protection is registering with `AddEventHandler`. Fixed in the checklist and in
  `templates/server.md`.
- **The `shop:buy` skeleton in `templates/server.md` omitted the post-condition guard** the checklist
  requires (`total <= 0 or total > Config.MaxTransaction`). Code generated from it failed its own
  checklist. The sample shop already had it.
- **`node_version '22'` was justified with "FiveM defaults to Node 16".** Current artifacts run all
  server JS on a bundled Node 22 and ignore the directive; it is kept only for pre-2026 artifacts.
- Templates are referenced through `${CLAUDE_SKILL_DIR}`, so they resolve when the build runs inside
  the user's project.
- The N+1 guidance now builds one `?` per value instead of implying `IN (?)` takes a list.

### Added
- GTA V Enhanced differences: Lua 5.5 loop variables, `loaded` resource state, strict NUI callbacks.
- `lua54 'yes'` is no longer generated (deprecated since June 2025). Steam identifiers are never used as
  a key.
- Checklist parity with audit 1.11/1.25/1.26: server-to-client callback replies bound to the asked
  player (with a template), internal and txAdmin events never net-registered, `GetInvokingResource()`
  semantics, Enhanced id reuse.
- Infinity checks, `source` after a yield, table-key whitelisting, self-targeting, anchored Lua
  patterns, claim-before-yield for shared loot/stock, grants for opened inventories, spawns from
  owned data only, JSON-path SQLi.
- Sandbox-aware output: suggest `add_convar_permission` for secret convars; never ask for
  `add_unsafe_*` or cross-resource `add_filesystem_permission`.
- Discord `allowed_mentions`, no secrets in replicated state or `sets`.

## [1.1.1] — 2026-09-04

Self-audit of the builder's own code, matching the pass done on the other two tools.

### Fixed
- **The installer left stale templates behind.** `copyDirRecursive` merged into the previous
  install, so a template removed or renamed upstream stayed on disk forever and the skill could
  still read guidance that no longer ships. `templates/` is now replaced wholesale. Verified by
  planting a file, reinstalling, and confirming it is gone.
- **`templates/security.md` presented `cache.ped` as the generic client rule.** `cache` is an ox_lib
  global; a standalone resource does not have it. Same defect class as the four ox_lib leaks fixed
  in v1.1.0, just missed on that pass.

### Added
- **`.github/consistency-check.mjs`, wired into CI.** Catches the two ways this repo actually drifts:
  a template that SKILL.md stops referencing and quietly goes dead, and an ox_lib global appearing
  in a section that never mentions ox_lib (so it reads as the standalone rule). The ox check is
  section-scoped, because the templates legitimately show ox_lib variants under an explicit
  "On ox_lib" heading. Verified against deliberate breakage: reintroducing the `lib.print.warn`
  bug from v1.1.0 and unreferencing a template both fail the build.

## [1.1.0] — 2026-09-04

Re-synced with `fivem-security-audit` v1.2.0. The audit gained ten check families this cycle, so the
claim that "pass this checklist and the audit scores 100" had quietly stopped being true. This
release makes it true again and fixes three internal inconsistencies found while checking.

### Fixed (the builder was contradicting itself)
- **`nui_callback_strict_mode 'true'` was required by the security checklist but absent from the
  manifest template** — the builder generated manifests that failed its own checklist.
- **Standalone templates used ox_lib APIs.** The server "Startup" snippet called
  `lib.checkDependency` / `lib.print.info` / `cache.resource`, and the client `onResourceStop`
  used `cache.resource`, inside templates that declare standalone as the default. Replaced with
  `GetResourceState` / `GetCurrentResourceName` / `print`, with the ox_lib equivalents noted.
- `bin/install.js` hardcoded "v1.0" in the banner; it now reads `package.json`.
- `examples/README.md` claimed the fixture is "what the skill produces". It is a flat teaching
  example while the templates scaffold a module architecture — the scope is now stated plainly.

### Added to generated code
- **Bounded arithmetic.** `lua54` integers wrap silently on overflow, so a validated-positive
  quantity against a server-authoritative price can still mint money (the product wraps negative and
  removing a negative amount adds). Templates now emit an operand cap *and* a post-condition guard;
  `examples/sample_shop` demonstrates both with a `Config.MaxTransaction` ceiling.
- **ACE over job strings for admin.** A job check is not a permission check — anything that can set
  a job inherits admin with it.
- **Connection phase / deferrals template**: reject on missing `license`, multi-identifier ban
  lookups, `deferrals.done()` on every branch including DB-error paths, fail closed.
- **HTTP handler template**: `SetHttpHandler` serves on the public game port, so generated handlers
  are authenticated (constant-time bearer compare, whitelisted paths, no `request.address` trust).
- **Client KVP guidance**: preferences only; authoritative state stays server-side.
- **Statebag-strict-safe state**: the server writes, the client reads, so generated resources
  survive `sv_stateBagStrictMode true`.
- **Build-chain hygiene in the NUI template**: commit the lockfile, no install scripts, no git/http
  dependency URLs, gitignore `node_modules`, ship source alongside the bundle, and build with
  `npm ci --ignore-scripts`.
- **`node_version '22'`** for server-side JS (FiveM defaults to Node 16.x, long EOL).
- **Secrets**: `set` convars, never `setr` — `setr` replicates to every client and is readable from
  the F8 console. Applies to webhooks and Discord bot tokens alike.
- **Player-data minimization** for logging and webhooks; capture uploads proxied server-side.
- **GTA V Enhanced awareness**: always-on pure mode, unsupported resource builders, statebag
  callback semantics, no escrow yet, .NET 10 for C#.
- New resource-type playbook rows: whitelist/queue, logging/report, HTTP/API.

## [1.0.0] — 2026-06-21

First release. Claude Code skill that scaffolds secure-by-default FiveM/RedM resources. Optimized for Opus 4.8.

- Modular templates: manifest, framework bridge, server, client, NUI, security checklist
- Auto-detect ESX / QBCore / QBox(ox_core) / ND_Core / standalone; RedM VORP/RSG/RedEM
- Security baked into every generated event (source, validation, rate limit, mutex, proximity, cleanup)
- NUI scaffold: XSS-safe, intent-only callbacks, CSP, browser preview mode
- Live reference lookup (docs.fivem.net natives, framework APIs, PlebMasters Forge assets, Context7) — no hallucinated signatures
- ox ecosystem template: lib.callback, ox_target, ox_inventory hooks, lib.points, lib.addCommand, lib.locale i18n
- TypeScript / build pipeline template (esbuild/Vite, typed natives, NUI HMR) — optional
- Pairs with fivem-security-audit — generated code is designed to score 100 on the audit

### Suite integration
- CI quality-gate template (`templates/ci.md`) — FiveM luacheck GitHub Action + `.luacheckrc` with Cfx globals.
- Build output points to the **Dei FiveM Toolkit** loop: build → audit (`fivem-security-audit`) → protect (`dei_security_scanner`).

### Consolidated from the landscape
Surveyed claude-fivem-dev, create-fivem-res, pe-cli, fivem-resource-maker and folded in their best ideas: dynamic native/doc fetching (claude-fivem-dev), TypeScript+build scaffolding and NUI HMR (create-fivem-res/pe-cli), ox-first patterns and asset discovery.

# Secure-by-Default Checklist

Run this before declaring a generated resource done. It mirrors `fivem-security-audit` — pass it and the audit scores 100.

> Keep this file in sync when the audit skill adds checks. If the audit gains a check that
> generated code can violate, it belongs here **and** in the template that emits that code.

## Server
- [ ] `local src = source` in every net event (never client-sent id)
- [ ] Every param validated: type, range, length, NaN (`v ~= v`)
- [ ] **Upper bound on every client-influenced quantity, before it is used in arithmetic**
- [ ] **Post-condition guard on computed amounts (`total > 0`)** — `lua54` integers wrap silently on
      overflow, so a positive qty against a server price can still produce a negative total, and
      removing a negative amount adds money
- [ ] Money as integers; `//` not `/` (in 5.4 `/` always yields a float)
- [ ] Rate limit on every net event; cleaned in `playerDropped`
- [ ] Mutex/lock on every money/item/transfer op; released in `playerDropped`
- [ ] Prices/amounts from server config/DB, never from client/NUI
- [ ] Negative amounts rejected
- [ ] Proximity check for world/shop/door actions
- [ ] Permissions checked server-side — **ACE preferred over a job-string check** (anything that can
      set a job otherwise inherits admin)
- [ ] SQL parameterized (`?`), never concatenated
- [ ] Server-only events use `AddEventHandler` or `source ~= 65535`
- [ ] Every source-keyed table cleaned in `playerDropped`
- [ ] **No unbounded loop or iteration driven by client input** — the server has one thread; an
      unyielding loop hangs it, it does not merely slow it
- [ ] **State bag writes for sensitive state happen server-side**, and change handlers check
      `replicated` — generated code must survive `sv_stateBagStrictMode true`

## Connection phase (only if the resource hooks `playerConnecting` / queue / whitelist)
- [ ] Reject when the player has no `license` identifier
- [ ] Ban/whitelist lookups match **multiple** identifiers (a single-identifier ban falls to any spoofer)
- [ ] `deferrals.done()` on **every** branch, including DB-error paths — a missed call hangs the
      connection forever
- [ ] No unescaped player-supplied text interpolated into `presentCard`
- [ ] Connection-phase tables cleaned; an abandoned connection may never reach `playerDropped`

## HTTP handlers (only if the resource calls `SetHttpHandler`)
- [ ] Authenticated — `SetHttpHandler` serves on the **public game port**, next to `/info.json`
- [ ] Secret in a convar loaded with `set` (never `setr`), compared in constant time
- [ ] `request.address` is not used as an authorization signal
- [ ] Request `path` whitelisted; never concatenated into a file path (traversal)
- [ ] Body size-capped in `setDataHandler`; `json.decode` in `pcall`
- [ ] Per-address rate limit; no privileged action without auth

## Client
- [ ] No unconditional `Wait(0)`; conditional/two-tier sleep
- [ ] Natives cached per frame (hoist `PlayerPedId()`; on ox_lib, `cache.ped`)
- [ ] `onResourceStop` restores focus/freeze/cam/tasks, deletes entities, removes zones
- [ ] `SendNUIMessage` throttled with change detection
- [ ] **Client KVP holds preferences only** (theme, scale, positions) — never money, permissions,
      cooldowns, purchase flags or secrets; the player owns that file

## NUI
- [ ] `textContent` / escape helper — never `innerHTML` with data
- [ ] Callbacks send intent only; server authoritative
- [ ] `message` listener validates shape
- [ ] `IS_BROWSER` preview present
- [ ] CSP meta + `nui_callback_strict_mode 'true'` **in the manifest**

## Build chain (any resource with a `web/` UI or server-side JS)
- [ ] Lockfile committed so the build is reproducible
- [ ] No `postinstall`/`preinstall`/`prepare` scripts in the resource's own `package.json`
- [ ] Dependency count proportionate; no git/tarball/http dependency URLs
- [ ] `node_modules/` gitignored, never shipped
- [ ] Built bundle committed **with its source** — a minified bundle alone is unauditable
- [ ] Server-side JS declares `node_version '22'` (FiveM defaults to Node 16.x, long EOL)

## Player data & logging
- [ ] Log the minimum identifying data needed; no IP addresses without a stated reason
- [ ] Webhook URLs in `server_scripts` only, from a convar loaded with `set` — **never `setr`**
      (`setr` replicates to every client and is readable from the F8 console)
- [ ] Discord bot tokens same rule; bot gets minimal permissions
- [ ] External identity checks (Discord roles) **fail closed** on API error or rate limit
- [ ] Log volume bounded; no unbounded log table growth
- [ ] Screenshot/capture uploads proxied server-side — never hand the client the destination URL

## Manifest / hygiene
- [ ] `fx_version 'cerulean'`, `lua54 'yes'`, `version`/`author`/`description`
- [ ] `nui_callback_strict_mode 'true'` when the resource has a UI
- [ ] No wildcard *executable* script includes
- [ ] Dependencies declared; sensitive config in `server_scripts` only
- [ ] No deprecated patterns (`RegisterServerEvent`, `Citizen.*`, `__resource.lua`, `mysql-async` if
      oxmysql present, **Mumble natives** — all deprecated, use the server-side Voice API)
- [ ] Config has only used values (no dead options)
- [ ] Target build considered: Legacy vs **GTA V Enhanced** (pure mode always on, resource builders
      unsupported, state bag callbacks only fire when the entity exists)

## Anti-pattern reminders (do NOT generate these)
- Client sending prices/amounts/coords the server then trusts
- `ExecuteCommand` with concatenated user input
- `PerformHttpRequest` + `load()` (that is the backdoor shape)
- `os.execute` / `io.popen` (no legitimate FiveM use); in JS, `child_process` / `eval` / `vm`
- Storing money as floats — use integer cents
- A secret in `setr`, in a shared/client file, or committed to the repo
- `if not ok then return true end` in a whitelist/permission check (fail-open)
- Authoritative state read back from client KVP or a client-written state bag

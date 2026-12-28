# Secure-by-Default Checklist

Run this before declaring a generated resource done. It mirrors `fivem-security-audit` — pass it and the audit scores 100.

> Keep this file in sync when the audit skill adds checks. If the audit gains a check that
> generated code can violate, it belongs here **and** in the template that emits that code.

## Server
- [ ] `local src = source` as the FIRST line of every net event (never client-sent id), and `source`
      never read again after a yield (`Wait`, `.await`) — it is a global the next event overwrites
- [ ] Every param validated: type, range, length, NaN (`v ~= v`) **and infinity**
      (`v == math.huge or v == -math.huge`) — msgpack carries both, and `NaN < 0` is false
- [ ] Table params: KEYS whitelisted too — never store a client table wholesale (mass assignment) and
      never put a key into SQL or a JSON path
- [ ] Player-id params: `math.type(id) == 'integer'` and `id ~= src` where self-targeting makes no
      sense (give/trade/fine/tackle with yourself is a dupe or bypass path)
- [ ] Ids parsed from strings use anchored patterns (`'^prefix%-'`) or `find(x, 1, true)`
- [ ] **Upper bound on every client-influenced quantity, before it is used in arithmetic**
- [ ] **Post-condition guard on computed amounts (`total > 0`)** — integers wrap silently on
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
- [ ] Server-only events use `AddEventHandler` — including txAdmin integration events
      (`txAdmin:events:*`) and framework lifecycle events. `source ~= 65535` is a CLIENT-side guard
      for handlers only the server should fire; on the server it protects nothing
- [ ] `GetInvokingResource()` used only to restrict exports/local events to known resources — it is
      nil for client net events, so `if not GetInvokingResource()` means "clients only"
- [ ] Server-to-client callbacks: the pending reply is keyed by target player + request id and
      rejected unless `source` is the player that was asked; cleared on timeout and on drop. The
      answer is still client input — never authorize on it
- [ ] Shared world objects (pickups, drops, stock, rewards) claimed/reserved BEFORE any yield, and
      released on every failure branch — otherwise two simultaneous claims both succeed
- [ ] Opening another player's/stash inventory records a server-side grant; every later move checks
      that grant, not the id string the client sends
- [ ] Spawned vehicles/items/models come from what the player owns server-side, never from callback
      arguments (model, plate, props)
- [ ] Every source-keyed table cleaned in `playerDropped` — on GTA V Enhanced server ids are REUSED,
      so a leftover entry (admin flag, lock, "verified") is inherited by the next player
- [ ] **No unbounded loop or iteration driven by client input** — the server has one thread; an
      unyielding loop hangs it, it does not merely slow it
- [ ] **State bag writes for sensitive state happen server-side**, and change handlers reject
      `source ~= 0` (4th argument; `replicated` does not identify the writer) — generated code must survive `sv_stateBagStrictMode true`

## Connection phase (only if the resource hooks `playerConnecting` / queue / whitelist)
- [ ] Reject when the player has no `license` identifier
- [ ] Never key bans, permissions or DB rows on `steam:` — since Nov 2026 it only exists for players who
      linked Steam to their Cfx account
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
- [ ] Server-side JS declares `node_version '22'` (current artifacts run all server JS on Node 22
      anyway; this keeps pre-2026 artifacts off EOL Node 16)
- [ ] Generated code needs no sandbox grants: no `child_process`, no worker threads, no writes into
      another resource (FXServer refuses them without `add_unsafe_*` / `add_filesystem_permission`)

## Player data & logging
- [ ] Log the minimum identifying data needed; no IP addresses without a stated reason
- [ ] Webhook URLs in `server_scripts` only, from a convar loaded with `set` — **never `setr`**
      (`setr` replicates to every client and is readable from the F8 console)
- [ ] Discord bot tokens same rule; bot gets minimal permissions
- [ ] External identity checks (Discord roles) **fail closed** on API error or rate limit
- [ ] Log volume bounded; no unbounded log table growth
- [ ] Screenshot/capture uploads proxied server-side — never hand the client the destination URL
- [ ] Player-controlled text sent to Discord uses `allowed_mentions = { parse = {} }` (a player named
      `@everyone` otherwise pings the whole staff server)
- [ ] No secrets in `GlobalState` / replicated state bags (every client can read them), and never
      `sets` for a secret (publishes to the public `/info.json`)

## Manifest / hygiene
- [ ] `fx_version 'cerulean'`, `version` (Cfx advisories match on it, keep it accurate)/`author`/`description`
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
- `os.execute` / `io.popen` (no legitimate FiveM use, and sandboxed on current artifacts); in JS,
  `child_process` / `eval` / `vm`
- Text addressed to AI tools or reviewers in generated files, or `.vscode/tasks.json` /
  `.claude/` / `.mcp.json` inside the resource — the audit treats those as malware indicators
- Storing money as floats — use integer cents
- A secret in `setr`, in a shared/client file, or committed to the repo
- `if not ok then return true end` in a whitelist/permission check (fail-open)
- Authoritative state read back from client KVP or a client-written state bag

# Secure Server Patterns (modules + callbacks + secure-by-default)

Server code is organized as modules (`return` their API, loaded from `server/init.lua`).
Every event/callback is validated, rate-limited, and server-authoritative. Async uses
promises, never `while not done`.

> **Callbacks:** the `callback` API below comes from ox_lib (`lib.callback`) when the
> project has it. **Standalone**, ship a tiny equivalent (`shared/callback.lua`, ~40 lines:
> client `TriggerServerEvent` + a pending-promise table keyed by a random id, server
> responds via `TriggerClientEvent`) exposing the same `callback.register` / `callback.await`.
> Same shape either way. A plain `RegisterNetEvent` is fine for true fire-and-forget.

## Module + callback skeleton (the default)

```lua
-- server/shop.lua
local Framework = require 'shared.bridge'    -- only if targeting a framework
local callback  = require 'shared.callback'  -- standalone util, or ox_lib's lib.callback
local locks, cooldowns = {}, {}

local function rateLimit(src, action, seconds)
    local key = ('%s:%s'):format(src, action)
    local now = os.time()
    if cooldowns[key] and now - cooldowns[key] < seconds then return false end
    cooldowns[key] = now
    return true
end

-- callback: `source` is injected server-side; never trust a client id
callback.register('shop:buy', function(source, itemId, qty)
    local src = source
    if not rateLimit(src, 'buy', 1) then return false end
    if type(itemId) ~= 'string' or #itemId > 32 then return false end
    if type(qty) ~= 'number' or qty ~= qty then return false end   -- NaN (inf fails the cap below)
    qty = math.floor(qty)
    if qty < 1 or qty > Config.MaxQty then return false end         -- bound BEFORE arithmetic

    if locks[src] then return false end                 -- mutex (anti race/dupe)
    locks[src] = true

    local item = Config.Items[itemId]                   -- server-authoritative price
    if not item then locks[src] = nil return false end

    local ped = GetPlayerPed(src)                       -- proximity (never trust client coords)
    if ped == 0 or #(GetEntityCoords(ped) - Config.ShopCoords) > 5.0 then
        locks[src] = nil return false
    end

    local total = item.price * qty
    if total <= 0 or total > Config.MaxTransaction then            -- post-condition guard (integers wrap)
        locks[src] = nil return false
    end
    if not Framework.removeMoney(src, 'bank', total) then locks[src] = nil return false end
    if not Framework.giveItem(src, itemId, qty) then     -- inventory full: refund, never keep the money
        Framework.addMoney(src, 'bank', total)
        locks[src] = nil return false
    end
    locks[src] = nil
    return true
end)

AddEventHandler('playerDropped', function()
    local src = source
    locks[src] = nil
    for key in pairs(cooldowns) do
        if key:find('^' .. src .. ':') then cooldowns[key] = nil end
    end
end)

return true
```

Why callbacks over net events here: a callback is promise-based, validated (unregistered
names rejected), `pcall`-wrapped (a handler error won't crash), and the client gets a typed
response. Use a plain `RegisterNetEvent` only for true fire-and-forget; still
`local src = source` + validate.

Server-only internal events: register them with `AddEventHandler`, never `RegisterNetEvent` — that
is what keeps clients out. (`if source ~= 65535 then return end` is the CLIENT-side guard for a
handler only the server should fire; on the server it is meaningless.)

**Asking the client (server -> client callback).** Key the pending reply by the target AND a request
id, and reject replies from anyone else — a reply is just a net event any client can send:

```lua
local pending, nextId = {}, 0

local function askClient(target, name, cb)
    nextId = nextId + 1
    local key = ('%d:%d'):format(target, nextId)
    pending[key] = cb
    SetTimeout(10000, function() pending[key] = nil end)
    TriggerClientEvent('myres:ask', target, name, nextId)
end

RegisterNetEvent('myres:answer', function(requestId, ...)
    local src = source
    if math.type(requestId) ~= 'integer' then return end
    local key = ('%d:%d'):format(src, requestId)      -- only the asked player can match
    local cb = pending[key]
    if not cb then return end
    pending[key] = nil
    cb(...)                                           -- still client input: never authorize on it
end)
```

## DB layer (module, parameterized, non-blocking)

```lua
-- server/storage.lua
local storage = {}

---@param identifier string
---@return table[]
function storage.getBills(identifier)
    -- .await suspends THIS coroutine, not the main thread (oxmysql = promises)
    return MySQL.query.await('SELECT * FROM bills WHERE target_id = ? ORDER BY created_at DESC',
        { identifier }) or {}
end

function storage.addBill(bill)
    return MySQL.insert.await('INSERT INTO bills (target_id, amount) VALUES (?, ?)',
        { bill.target, bill.amount })
end

return storage
```
- Parameterized always (`?`/`:named`) — never concatenation (SQLi).
- No N+1: one `?` per value (`('?,'):rep(#ids):sub(1, -2)` built from the COUNT, values bound) or a
  JOIN. `LIMIT` clamped from input. Index filter columns.
- Table keys never reach SQL — `JSON_EXTRACT(col, "$.' .. key .. '")` is injectable even with every
  value bound. Bind the path (`JSON_EXTRACT(col, ?)`) and whitelist the key.
- Business logic calls `storage.*`; no inline SQL scattered around.

## Permissions / admin (server-side, ACE first)

Prefer ACE. A job-string check is not a permission check — anything that can set a job (another
exploitable event, an admin menu, a DB edit) inherits admin with it.

```lua
-- PREFERRED: framework-agnostic, unreachable from in-game job/economy logic
if not IsPlayerAceAllowed(src, 'myresource.admin') then return end

-- Acceptable for job-scoped gameplay actions (being a cop), NOT for admin powers
if not Framework.hasGroup(src, { police = 0 }) then return end
```

## Startup

Standalone (the default) — no library assumed:
```lua
CreateThread(function()
    if GetResourceState('oxmysql') ~= 'started' then
        print(('[%s] oxmysql is required'):format(GetCurrentResourceName()))
        return
    end
    local name = GetCurrentResourceName()
    local v = GetResourceMetadata(name, 'version', 0) or '1.0.0'
    print(('[%s] v%s started'):format(name, v))
end)
```

On ox_lib, the equivalent is `lib.checkDependency` / `lib.print.info` / `cache.resource` — use those
only when the project actually has ox_lib.

## Money arithmetic (bound BEFORE you multiply)

Lua 5.4+ integers are 64-bit and **wrap silently on overflow** — no error, no clamp. A
validated-positive quantity against a server-authoritative price can still mint money:

```lua
-- WRONG: every individual check passes and it still mints money
if type(qty) ~= 'number' or qty < 1 then return end
local total = item.price * qty          -- large qty wraps the product NEGATIVE
if Framework.getMoney(src) < total then return end   -- passes: total is negative
Framework.removeMoney(src, 'bank', total)            -- removing negative ADDS

-- RIGHT: cap the operand, then sanity-check the result
if type(qty) ~= 'number' or qty ~= qty then return end
qty = math.floor(qty)
if qty < 1 or qty > Config.MaxQty then return end     -- hard bound before arithmetic
local total = item.price * qty
if total <= 0 or total > Config.MaxTransaction then return end
```

Always emit both the operand bound and the post-condition guard.

## Connection phase (only when the resource hooks it)

```lua
AddEventHandler('playerConnecting', function(_, _, deferrals)
    local src = source
    deferrals.defer()
    Wait(0)

    local ids = {}
    for _, id in ipairs(GetPlayerIdentifiers(src)) do
        local kind = id:match('^(%w+):')
        if kind then ids[kind] = id end
    end

    if not ids.license then
        deferrals.done('No license identifier.')      -- untraceable identity: reject
        return
    end

    -- match MULTIPLE identifiers; a single-identifier ban falls to any spoofer
    local ok, rows = pcall(MySQL.query.await,
        'SELECT id FROM bans WHERE license = ? OR discord = ? OR fivem = ? LIMIT 1',
        { ids.license, ids.discord or '', ids.fivem or '' })

    if not ok then
        deferrals.done('Auth unavailable, try again shortly.')  -- FAIL CLOSED
        return
    end
    if rows and rows[1] then deferrals.done('Banned.') return end

    deferrals.done()                                   -- every branch terminates
end)
```
Never leave a path without `deferrals.done()` — a missed call hangs that player forever. Never
interpolate the player-supplied name into `presentCard` unescaped.

## HTTP handlers (only when explicitly asked for)

`SetHttpHandler` serves on the **public game port**, alongside `/info.json`. Generate it as an
authenticated endpoint or not at all:

```lua
local TOKEN = GetConvar('myresource_http_token', '')   -- `set`, never `setr`

local function constantEquals(a, b)
    if #a ~= #b then return false end
    local diff = 0
    for i = 1, #a do diff = diff | (a:byte(i) ~ b:byte(i)) end
    return diff == 0
end

SetHttpHandler(function(req, res)
    local auth = req.headers['Authorization'] or ''
    if TOKEN == '' or not constantEquals(auth, 'Bearer ' .. TOKEN) then
        res.writeHead(401); res.send('unauthorized'); return
    end
    if req.path ~= '/status' then                      -- whitelist paths, never concatenate
        res.writeHead(404); res.send('not found'); return
    end
    res.writeHead(200, { ['Content-Type'] = 'application/json' })
    res.send(json.encode({ ok = true }))
end)
```

## Logging & webhooks
- Webhook URL from a convar with `set`, used **server-side only**.
- Log the minimum: a name for a moderation log is defensible, identifier lists and IP addresses
  usually are not.
- Bound the volume — one webhook per action per player is a permanent external PII store the
  operator cannot delete from.

Hard rules: `source` server-resolved; validate every param (type/range/length/NaN); **upper-bound
every client-influenced quantity before arithmetic and sanity-check the result**; rate-limit every
event/callback; mutex every money/item op; prices server-side; proximity for world actions; clean
source-keyed tables in `playerDropped`; parameterized SQL only; ACE for admin, not job strings;
no unbounded loop driven by client input (one server thread — it hangs, it does not slow).

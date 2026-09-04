# Example output

`sample_shop/` is a **minimal, flat illustration of the security patterns** — deliberately small
enough to read end to end in a minute.

Every server event resolves `source` server-side, validates its input, bounds the quantity *and*
sanity-checks the computed total (lua54 integers wrap silently), rate-limits, locks against dupes,
reads the price from config and never from the client, checks proximity, and cleans up on
`playerDropped`. The client thread is two-tier so it costs nothing while you are away from the shop.

> **Scope note:** this fixture uses a flat script layout and a `Config` global because it is a
> teaching example. A real generated resource uses the full module architecture — one `init.lua`
> entrypoint per side, each module `return`ing its API, `config.lua` returning a table, zero
> resource globals, JSON locales and a `.luarc.json`. See `templates/architecture.md` and
> `templates/fxmanifest.md` for what the skill actually scaffolds.

It is meant to be read, not deployed as-is. Generate your own with:

```
/fivem-resource-builder
```

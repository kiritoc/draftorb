# Item model fixture (patch 16.24)

Committed inputs of the item model for engine tests. Tests must not read the gitignored `data/public` directory (docs/TESTING.md), so this directory holds a frozen copy.

| File | Content |
| --- | --- |
| `item-shop.json` | Ranked Summoner's Rift shop items with structured effects (`schemaVersion` 3), as built by `pnpm etl static` |
| `champion-profiles.json` | Champion profiles, as built by `pnpm etl static` |
| `items.json` | Data Dragon catalog trimmed to the shop items and their recipe trees; fields `id`, `name`, `icon`, `goldTotal`, `purchasable`, `from` (it still parses with `itemsMapSchema`) |
| `item-classes.json` | Copy of the patch's item classes |
| `item-priors-<ROLE>.json` | Observed finished-item order for SUPPORT, TOP and JUNGLE, built from the 16.23 recorded shop decisions (`pnpm etl item-harness`) exactly as the export builds `roles/<ROLE>/item-priors.json` (D-022 experts, D-102 cap and distinct players); counts only, no identifiers |

## Sources

- Riot Games Data Dragon 16.24.1 (`item.json`, `champion.json`).
- Purchase counts from the project's stored 16.23 match timelines (aggregated and gated, as in the public exports).
- League of Legends Wiki, [Module:ItemData/data](https://wiki.leagueoflegends.com/en-us/Module:ItemData/data), licensed CC BY-SA 3.0. The item effects in `item-shop.json` are derived from it.

## Regenerate

```
pnpm etl item-model-data 16.24 --wiki-module=data/raw/wiki/16.24/item-data.lua   # from the kept wiki module
pnpm etl item-harness --patches=16.23,16.24   # needs the local database
pnpm etl item-model-fixture --patch-dir=data/public/16.24 --out=packages/engine/test/fixtures/item-model --train=16.23
```

`item-shop.json` is built from the wiki module kept in `data/raw/wiki/16.24/item-data.lua` (fetched on 2026-12-14, SHA-256 `d7aa5012...b0dd5ee`), so a parser change is compared on the same source. It was last rebuilt on 2026-12-15 (D-177 phase 4: the champion's size classified as not a value); `pnpm etl item-model-fixture` then rewrote the directory byte for byte. Only a first run needs `pnpm etl static 16.24`: it fetches the wiki again, keeps the module, rewrites `data/public/16.24` and deletes its `manifest.json` (restore or re-export it afterwards). Regenerate only when the item model inputs change on purpose, and review the diff: engine test expectations depend on these values and on the shipped weights of `draft-config.ts` (run `calibration-phase4`).

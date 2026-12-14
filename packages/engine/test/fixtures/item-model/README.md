# Item model fixture (patch 16.24)

Committed inputs of the item model for engine tests. Tests must not read the gitignored `data/public` directory (docs/TESTING.md), so this directory holds a frozen copy.

| File | Content |
| --- | --- |
| `item-shop.json` | Ranked Summoner's Rift shop items with structured effects (`schemaVersion` 2), as built by `pnpm etl static` |
| `champion-profiles.json` | Champion profiles, as built by `pnpm etl static` |
| `items.json` | Data Dragon catalog trimmed to the shop items and their recipe trees; fields `id`, `name`, `icon`, `goldTotal`, `purchasable`, `from` (it still parses with `itemsMapSchema`) |
| `item-classes.json` | Copy of the patch's item classes |

## Sources

- Riot Games Data Dragon 16.24.1 (`item.json`, `champion.json`).
- League of Legends Wiki, [Module:ItemData/data](https://wiki.leagueoflegends.com/en-us/Module:ItemData/data), licensed CC BY-SA 3.0. The item effects in `item-shop.json` are derived from it.

## Regenerate

```
pnpm etl static 16.24
pnpm etl item-model-fixture --patch-dir=data/public/16.24 --out=packages/engine/test/fixtures/item-model
```

`pnpm etl static` rewrites `data/public/16.24` and deletes its `manifest.json` (restore or re-export it afterwards). Regenerate only when the item model inputs change on purpose, and review the diff: engine test expectations depend on these values.

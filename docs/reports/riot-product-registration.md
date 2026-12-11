# Riot Developer Portal: product registration update (D-165)

Prepared 2026-12-09 for the owner to paste into the DraftOrb product page on the Riot Developer Portal. DraftOrb is already registered as a personal product (RIOT_API.md, verified 2026-11-12). This update adds the local client endpoints that D-140 and D-144 require to be disclosed. Nothing here is submitted automatically.

Check before submitting: the endpoint lists below were read from the code on 2026-12-09 (`apps/desktop/src-tauri/src/lcu.rs`, `live_client.rs`, `packages/etl/src/riot/client.ts`); the Live Client list was re-checked on 2026-12-11 after the HTTPS change (same two endpoints). Re-check them if those files changed.

## Product description

DraftOrb is a free, personal League of Legends companion for one player, run locally on Windows 11. During champion select it ranks champions for the player's role from aggregated ranked solo/duo statistics. It suggests runes, summoner spells and starting items after lock-in. During a game it proposes several options for the next item, with one highlighted, from the local Live Client Data API. It never changes game files, reads game memory, injects input or draws an overlay. It is not distributed to the public (personal key, D-141).

## Riot Games API (server-side, scheduled data pipeline)

Platform EUW1 / regional route `europe`, queue 420 only. Read-only.

| API                 | Endpoints                                                                                                                   | Use                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| league-v4           | `entries/{queue}/{tier}/{division}`, `challengerleagues`, `grandmasterleagues`, `masterleagues`, `entries/by-puuid/{puuid}` | Find ranked players and their rank     |
| match-v5            | `matches/by-puuid/{puuid}/ids`, `matches/{matchId}`, `matches/{matchId}/timeline`                                           | Match results, item and lane timelines |
| champion-mastery-v4 | `champion-masteries/by-puuid/{puuid}/by-champion/{championId}`, `champion-masteries/by-puuid/{puuid}/top`                   | Champion experience                    |
| account-v1          | `accounts/by-riot-id/{gameName}/{tagLine}`                                                                                  | The owner's own profile only           |

Only anonymized aggregates are published (no PUUIDs, Riot IDs or match ids). Data Dragon provides static data and images.

## League Client API (LCU), local, read-only

Polled about every 2 seconds while the client runs, GET only, on `127.0.0.1` with the lockfile credentials. A setting turns it off (`lcuEnabled`).

| Endpoint                              | When                                  | Use                                     |
| ------------------------------------- | ------------------------------------- | --------------------------------------- |
| `GET /lol-gameflow/v1/gameflow-phase` | every poll                            | Detect champion select                  |
| `GET /lol-champ-select/v1/session`    | only while the phase is `ChampSelect` | Fill picks, assigned positions and bans |

No other LCU endpoint is called. No summoner names, Riot IDs or chat are read.

## Live Client Data API, local, read-only

GET only, on `127.0.0.1:2999` (HTTPS first, HTTP fallback). Used by the Game screen for in-game item suggestions for the owner's personal use: several options, one highlighted, never a single prescription. Reading is on by default, with a Settings toggle to turn it off (D-140, D-166, D-173).

| Endpoint                         | Use                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET /liveclientdata/gamestats`  | Game time                                                                                                     |
| `GET /liveclientdata/playerlist` | The ten players' champions and teams, with the fields mapped to the shared `GameState` (no names or Riot IDs) |

`/liveclientdata/allgamedata` and `/liveclientdata/activeplayer` are never called.

## Legal notice shown in the app

Every screen shows Riot's non-endorsement notice: "DraftOrb is not endorsed by Riot Games and does not reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc."

# BingoKing – Local Development Server

A self-contained Node.js backend that lets you run the **BingoKing** (S152-BingoKing) HTML5 game entirely offline.  
It serves the game's static assets and answers every game API call the client makes, including full bingo-card logic, jackpot progression, extra-game, and bonus-game flows.

---

## Table of Contents

1. [Quick Start](#quick-start)
2. [Project Structure](#project-structure)
3. [Architecture Overview](#architecture-overview)
4. [API Reference](#api-reference)
   - [Transport – ARK Protocol](#transport--ark-protocol)
   - [Authentication Endpoints](#authentication-endpoints)
   - [Game Command Endpoints](#game-command-endpoints)
   - [Jackpot Command Endpoints](#jackpot-command-endpoints)
   - [Static File Serving](#static-file-serving)
5. [Game Logic Deep-Dive](#game-logic-deep-dive)
   - [Session Management](#session-management)
   - [Bingo Card System](#bingo-card-system)
   - [Ball Draw & Win Evaluation](#ball-draw--win-evaluation)
   - [Win Line Definitions](#win-line-definitions)
   - [Odds Table](#odds-table)
   - [Extra Game (SG_EXTRA)](#extra-game-sg_extra)
   - [Bonus Game (SG_BONUS)](#bonus-game-sg_bonus)
   - [Jackpot System](#jackpot-system)
6. [Frontend Shim (index.html patches)](#frontend-shim-indexhtml-patches)
7. [Configuration](#configuration)
8. [Known Limitations](#known-limitations)

---

## Quick Start

```bash
cd backend
npm install
npm start
```

Open in your browser:

```
http://127.0.0.1:8080/www.playwinmobi.com/Game/S152-BingoKing/7147.0/web-mobile/index.html
```

Requires **Node.js ≥ 18**.

---

## Project Structure

```
BingoKing/
├── backend/                          ← Node.js server (the only code you need to run)
│   ├── package.json
│   └── src/
│       ├── server.js                 ← Entry point – starts Express on HOST:PORT
│       ├── app.js                    ← Express app factory (routes, CORS, headers)
│       ├── config/
│       │   └── constants.js          ← HOST, PORT, ARK credentials, project root
│       ├── controllers/
│       │   ├── arkController.js      ← API request handler (ARK protocol routing)
│       │   └── staticController.js   ← Static file server with remote-fetch fallback
│       ├── routes/
│       │   ├── arkRoutes.js          ← POST /*/command|drtcmd|login|auth
│       │   └── staticRoutes.js       ← GET/HEAD /* (catch-all static)
│       ├── services/
│       │   ├── gameStateService.js   ← ALL game logic (cards, balls, wins, SG flows)
│       │   └── jackpotService.js     ← Jackpot pools, contributions, hit rolls
│       └── utils/
│           ├── arkCodec.js           ← Base64-JSON encode/decode helpers
│           └── httpHeaders.js        ← CORS + cache headers
│
└── www.playwinmobi.com/              ← Cached game assets (served as static files)
    └── Game/S152-BingoKing/7147.0/web-mobile/
        ├── index.html                ← Game entry point + offline shim patches
        └── assets/main/index.js     ← Minified Cocos2d-js game bundle (patched)
```

---

## Architecture Overview

```
Browser (game client)
       │  POST /fish.chrismoney19.com9550/command
       │  body: base64-encoded JSON  (ARK protocol)
       ▼
┌─────────────────────────────────┐
│  Express app  (backend/src/)    │
│                                 │
│  arkRoutes  ──►  arkController  │
│                      │          │
│               gameStateService  │  ← all game state + logic
│               jackpotService    │  ← jackpot pools + hit rolls
│                                 │
│  staticRoutes ──► staticController  │
│    (serve local files OR proxy  │
│     from remote CDN if missing) │
└─────────────────────────────────┘
```

All game API calls go through a single POST endpoint.  
All static asset requests are handled by the catch-all static controller.

---

## API Reference

### Transport – ARK Protocol

Every game API call is a **POST** request with a plain-text body containing a **base64-encoded JSON** object.

**Request body format:**

```
base64( JSON.stringify({
  ark_data: base64( JSON.stringify({
    cmd_name: "COMMAND_NAME",
    cmd_sn:   "sequence-number",
    ark_id:   "player-id",
    cmd_data: { ...command-specific fields... }
  }))
}) )
```

Alternatively the body may be a flat JSON object with `cmd_name` at the root (legacy format).

**Response format:**

The server always returns a base64-encoded JSON string:

```
base64( JSON.stringify({
  cmd_id:   "gameBingoKing",
  cmd_name: "COMMAND_NAME",
  cmd_sn:   "sequence-number",
  result:   0,
  data:     { ...response payload... },
  cmd_data: { result: 0, data: { ...response payload... } }
}) )
```

`result: 0` always means success.

---

### Authentication Endpoints

These endpoints do not require ARK encoding and always return success.

#### `POST /*/login`

Returns a guest auto-login token.

**Response:**
```json
{
  "auto_id": "local-auto",
  "invite_code": "local-invite"
}
```

---

#### `POST /*/auth`

Returns a static ARK session credential.

**Response:**
```json
{
  "ark_id":    "local-ark-id",
  "ark_token": "local-ark-token"
}
```

---

#### `GET /{host-segment}`

Root path probe – used by the game client to confirm the API server is reachable.  
Returns the ARK key as plain text: `local-ark-key`

---

### Game Command Endpoints

All game commands go to `POST /fish.chrismoney19.com9550/command` (or `/*/command`).

---

#### `JOIN_GAME`

Called once when the game scene loads. Returns the full initial game state.

**Request `cmd_data`:**

| Field | Type | Description |
|---|---|---|
| `bet` | number | Desired bet per card (1–15 × 5, i.e. 5–75) |
| `jp_bet` | number | JP side-bet amount (0 = opt out) |
| `play_card` | boolean[] | Which of the 4 cards are active |
| `all_card_number` | number[][] | 4 × 15 custom card numbers (column-major) |
| `cid` | number | Client request ID (echoed back) |

**Response `data`:**

| Field | Type | Description |
|---|---|---|
| `cid` | number | Echoed request ID |
| `ratio` | number | Always `1` |
| `bet` | number | Current bet per card |
| `jp_bet` | number | Current JP side-bet |
| `bet_range` | number[] | Valid bet values: `[5,10,15,...,75]` |
| `card_range` | number[] | Valid card IDs: `[1,2,3,4]` |
| `jp_info` | object | Current jackpot pool values (see Jackpot section) |
| `feature` | array | `[{ id:"jp", data:{ jackpot: <centerJackpotValue> } }]` |
| `play.feature` | array | Same as `feature` (compatibility copy) |
| `player_info` | object | `{ entries, winning, winnings }` |
| `bingo_table` | object | `{ odds: number[], line: number[][] }` – all 18 line definitions |
| `sg_id` | string | `"none"` |
| `total_win` | number | `0` |
| `bingo_number` | number[] | Last round's 30 drawn balls |
| `extra_bingo_number` | array | `[]` |
| `fake_extra_bingo_number` | array | `[]` |
| `card` | Card[] | Current state of all 4 bingo cards |
| `bingo_table_status` | object | `{ win: lineId[], pre_win: [{id, pos}] }` |

---

#### `PLAY`

Called each time the player presses the **Jugar** (Play) button. Runs a full bingo round.

**Request `cmd_data`:**

| Field | Type | Description |
|---|---|---|
| `bet` | number | Bet per card |
| `jp_bet` | number | JP side-bet |
| `play_card` | boolean[] | Active card flags |
| `all_card_number` | number[][] | Card numbers |
| `cid` | number | Client request ID |

**Response `data`:**

| Field | Type | Description |
|---|---|---|
| `cid` | number | Echoed request ID |
| `win_type` | number | `1` = any win, `0` = no win |
| `total_win` | number | Total coins won this round |
| `sg_id` | string | Next sub-game: `"none"`, `"extra_game"`, or `"bonus_game"` |
| `jackpot_win` | object\|null | `{ tier, type, payout }` if jackpot was hit, else `null` |
| `jp_info` | object | Updated jackpot pool values |
| `feature` | array | `[{ id:"jp", data:{ jackpot: <value> } }]` center jackpot |
| `play.feature` | array | Same (compatibility copy) |
| `player_info` | object | `{ entries, winning, winnings }` |
| `bingo_number` | number[] | 30 drawn ball numbers for this round |
| `card_update_sequence` | object[] | Per-ball snapshots: `[{ card, bingo_table_status, win }]` – 30 entries |

**Debit formula:**  
`entries -= (bet × activeCards) + jp_bet`  
`entries += total_win`

---

#### `SG_PLAY`

Handles sub-game interactions. The actual sub-game type is determined by `sg_id`.

---

##### Extra Game (`sg_id = "extra_game"`)

The extra game lets the player reveal additional balls beyond the base 30.

**First call** (initialization):

**Request `cmd_data`:**
```json
{ "sg_id": "extra_game", "cid": 0 }
```

**Response `data`:**

| Field | Type | Description |
|---|---|---|
| `sg_id` | string | `"extra_game"` |
| `sg_state` | string | `"init"` |
| `extra_bet` | number | Cost for the next extra ball |
| `jp_bet` | number | `0` (JP side-bet is not charged in extra) |
| `total_win` | number | Accumulated win so far |
| `extra_bingo_number` | number[] | 10 slots, `-1` = unrevealed |
| `best_case` | object | `{ id, pos }` – best card position to pick |

**Subsequent calls** (pick a ball):

**Request `cmd_data`:**

| Field | Type | Description |
|---|---|---|
| `sg_id` | string | `"extra_game"` |
| `pos` | number | Slot index to reveal (0–9) |
| `is_collect` | bool/number | `1` = collect and end extra, `0` = continue |
| `use_win` | number | Use winnings to pay extra_bet (if supported) |

**Response `data`:**

| Field | Type | Description |
|---|---|---|
| `sg_state` | string | `"process"` or `"end"` |
| `next_sg_id` | string | `"none"` or `"bonus_game"` |
| `extra_bet` | number | Updated cost for next pick |
| `card_update` | object | `{ card, bingo_table_status, win }` for this pick |
| `total_win` | number | Running total |
| `extra_bingo_number` | number[] | Updated slot array |
| `fake_extra_bingo_number` | number[] | (on `end`) All 10 slots filled for display |
| `best_case` | object | Next recommended pick |

**Extra bet pricing formula:**  
`extra_bet = max(curve_target, dynamic_target, incremental_target)`  
- `curve_target = totalBet × ratio[openedSlots]` (ratios: 1.0 → 7.75 across 10 steps)  
- `dynamic_target = totalBet + floor(totalWin / (totalBet×2)) + floor(yellowScore / (totalBet×10))`  
- `incremental_target = prev_extra_bet + max(1, ball_yellow_step, win_step, pressure_step)`  
- Maximum cap: `totalBet × 80`

---

##### Bonus Game (`sg_id = "bonus_game"`)

A 4-reel slot machine triggered when BONUS line patterns are matched.

**First call** (initialization):

**Response `data`:**

| Field | Type | Description |
|---|---|---|
| `sg_id` | string | `"bonus_game"` |
| `sg_state` | string | `"init"` |
| `reel_strip` | number[][] | 4 reels × 24 symbols – full strip for animation |
| `reel_result` | number[] | 4 starting symbols |
| `odds_table` | number[][] | 4×3 payout table (symbols 0–3, counts 2–4) |
| `total_win` | number | Base-game win carried forward |

**Subsequent calls** (spin the bonus reels):

**Request `cmd_data`:**
```json
{ "sg_id": "bonus_game" }
```

**Response `data`:**

| Field | Type | Description |
|---|---|---|
| `sg_state` | string | `"process"` or `"end"` |
| `reel_result` | number[] | 4 symbols for this spin (0–4, where 4 = EXIT) |
| `bingo_line` | number[][] | `[leftLine, rightLine]` – 4-element match masks |
| `bonus_this_win` | number | Win from this single spin |
| `bonus_total_win` | number | Cumulative bonus win |
| `total_win` | number | Base win + bonus win total |
| `game_win` | number | (on `end`) Base-game win |

**Bonus symbols:**

| Symbol | Weight | Description |
|---|---|---|
| 0 | 24 | Symbol A (highest match odds) |
| 1 | 22 | Symbol B |
| 2 | 20 | Symbol C |
| 3 | 18 | Symbol D (lowest match odds) |
| 4 | 16 | EXIT – ends the bonus round |

**Bonus payout table** (`odds_table[symbol][matchCount-2]`):

| Symbol | 2 match | 3 match | 4 match |
|---|---|---|---|
| 0 | 40× | 250× | 500× |
| 1 | 25× | 150× | 400× |
| 2 | 15× | 90× | 325× |
| 3 | 10× | 60× | 250× |

Win = `multiplier × bet`.  
The round ends when `exitCount >= 2` on a spin, or after a hard cap of **5 spins**.

---

#### `KioskUrl`

Returns the server connection URL for the game's network layer.

**Response:**
```json
{
  "cid":    0,
  "status": 0,
  "url":    "http://127.0.0.1:8080",
  "surl":   "http://127.0.0.1:8080"
}
```

---

#### `gameSettle`

Called at end-of-round to settle any outstanding balance changes.

**Response:** `{ "status": 0 }`

---

#### `jplog`

Requests jackpot win history.

**Response:** `{ "list": [] }` (history not persisted locally)

---

### Jackpot Command Endpoints

Both endpoints go to `POST /fish.chrismoney19.com9550/command` with the respective `cmd_name`.

---

#### `jp` / `ingame_jp`

Polls current jackpot values. Used by the in-game jackpot display on a timer.

**Response `data`:**

| Field | Type | Description |
|---|---|---|
| `jp0` | number | Grand jackpot pool value |
| `jp1` | number | Major jackpot pool value |
| `jp2` | number | Minor jackpot pool value |
| `jp3` | number | Mini jackpot pool value |
| `0`–`3` | number | Same values by numeric key (alternative access) |
| `jackpot` | number | Center jackpot value (displayed in the middle bar) |
| `jp_rate` | number | Always `1` |
| `exchange_rate` | number | Always `1` |

---

#### `req`

Registers a jackpot eligibility request (ACK handshake).

**Response:**
```json
{
  "machine":    "1128",
  "JPSerialID": "local-<timestamp>"
}
```

---

#### `candidate`

Acknowledges a jackpot candidate submission.

**Response:**
```json
{ "JPSerialID": "local-<timestamp>" }
```

---

### Static File Serving

`GET /*` — Serves any file under the project root by mirroring the URL path to the filesystem.

**Behavior:**
1. Resolve URL path → local file path (path-traversal safe).
2. If the local file exists and is valid → serve it directly.
3. If the local file is missing or invalid (e.g. a placeholder HTML error page stored where an asset should be) → attempt to fetch from the real remote CDN URL and cache it locally.
4. If both fail → `404 Not Found`.

**Asset validation:** Binary assets (PNG, JPG, GIF, JS, CSS) are checked for the correct magic bytes / content-type. An HTML error page saved as `image.png` will be rejected and re-fetched.

---

## Game Logic Deep-Dive

### Session Management

Each player session is keyed by `{urlPathPrefix}::{ark_id}`.  
Sessions are stored in memory (lost on server restart).

**Default session values:**

| Field | Default | Description |
|---|---|---|
| `entries` | 16983 | Player balance (coins) |
| `winning` | 0 | Last round win |
| `bet` | 5 | Bet per card |
| `jpBet` | 2 | JP side-bet per spin |
| `round` | 0 | Round counter (seeds RNG) |
| `playCard` | `[true,true,true,true]` | All 4 cards active |
| `cardNumbers` | built-in 4×15 preset | Card number layout |

---

### Bingo Card System

Each game has **4 bingo cards**. Each card is a **3 rows × 5 columns** grid = **15 numbers**.

**Storage order:** Internal logic uses **row-major** order (left-to-right, top-to-bottom).  
**Wire format:** The frontend expects **column-major** order (top-to-bottom, left-to-right).  
The `toFrontendOrder` / `toRowMajorOrder` functions convert between these.

**Number state values:**

| Value | Meaning |
|---|---|
| 0 | Unopened |
| 1 | Opened (ball was drawn) |
| 2 | WIN (part of a completed pattern) |
| 3 | LISTEN / pre-win (one ball away from completing a pattern) |

---

### Ball Draw & Win Evaluation

Each round draws exactly **30 balls** from numbers 1–60 without replacement.

The draw order is **deterministic** per round (seeded by `round` number):  
`seed = 1000 + round × 7919`  
Uses a fast 32-bit MWC (Multiply-With-Carry) PRNG shuffled with Fisher-Yates.

The server evaluates card state **after each ball** and builds `card_update_sequence` — a 30-entry array where each entry shows which new patterns were completed on that ball.

---

### Win Line Definitions

18 line patterns are defined. Each pattern is a bitmask over the 15 card positions (row-major).

| ID | Name | Description |
|---|---|---|
| 0 | line_1 | All 15 cells (full card) |
| 1 | line_2 | All minus center column mid cells |
| 2 | line_3 | All minus specific cells |
| 3 | line_4 | All minus 3 center cells |
| 4 | line_5 | Alternating pattern |
| 5 | line_6 | 10-cell pattern |
| 6 | line_7 | 9-cell pattern |
| 7 | line_8a | 10-cell: top 2 rows |
| 8 | line_8b | 10-cell: row 1 + row 3 |
| 9 | line_8c | 10-cell: bottom 2 rows |
| 10 | line_11 | Odd positions only (8 cells) |
| 11 | line_12 | Corner + center pattern (7 cells) |
| 12 | line_13 | Diagonal-like (7 cells) |
| 13 | line_14 | Four corners + center (5 cells) |
| 14 | line_15 | Diamond-like (5 cells) |
| 15 | LINE_1 | Top row only (5 cells) |
| 16 | LINE_2 | Middle row only (5 cells) |
| 17 | LINE_3 | Bottom row only (5 cells) |

Lines 1–3 (`line_2`, `line_3`, `line_4`) are the **BONUS triggers** — matching any of these starts the Bonus Game after the Extra Game ends.

---

### Odds Table

Win = `BASE_ODDS[lineId] × bet × matchedCards`

| Line ID | Multiplier |
|---|---|
| 0 (full card) | 1500× |
| 1, 2 | 700× |
| 3 | 600× |
| 4 | 300× |
| 5 | 200× |
| 6, 7, 8, 9 | 100× |
| 10, 11 | 45× |
| 12 | 13× |
| 13 | 8× |
| 14, 15, 16, 17 | 3× |

---

### Extra Game (SG_EXTRA)

Triggered when either:
- Any win pattern is matched after 30 balls, **OR**
- The total `yellowScore` (sum of pre-win scores) exceeds `totalBet × 4`

The extra game offers **10 ball slots**. The player pays `extra_bet` per pick.  
Extra balls are drawn server-side (client's `bingo_number` hint is ignored).

The candidate pool is built from all card numbers that were not opened in the base 30 balls, then shuffled with a round-seeded PRNG. This guarantees the pool contains only numbers that can actually help the player.

---

### Bonus Game (SG_BONUS)

Triggered when `line_2`, `line_3`, or `line_4` patterns are matched (top BONUS icons on the card).  
It may chain from the Extra Game (when the pattern is completed during extra picks).

The bonus round is a **4-reel, 1-line slot machine**.  
Each reel shows one of 5 symbols (0–3 = scoring, 4 = EXIT).

Win is calculated from left and right matching groups:
- If left symbol (reel 0) matches 2–4 reels → payout based on `odds_table`
- If right symbol (reel 3) matches 2–4 reels → payout based on `odds_table`
- If both sides match the same symbol → only left side pays

The round ends when **2 EXIT symbols** appear. A hard spin cap of **5 spins** is enforced — on the 5th spin, the server guarantees ≥ 2 EXIT symbols in the result.

---

### Jackpot System

The jackpot system (`jackpotService.js`) runs as a **module-level singleton** — state persists across sessions but resets on server restart.

#### Four-Tier Jackpot Pools

| Tier | ID | Initial Value | Contribution Weight |
|---|---|---|---|
| Grand | `jp0` | 55,114 | 46% |
| Major | `jp1` | 21,034 | 29% |
| Minor | `jp2` | 12,761 | 17% |
| Mini  | `jp3` | 3,669  | 8%  |

#### Center Jackpot

A separate jackpot displayed in the game's middle black bar. Initial value: **26,622**.

#### Contribution (Pool Growth)

On each spin, there is a **10% chance** (`CONTRIBUTE_CHANCE = 0.1`) that the pools actually grow.  
When a contribution does occur:

```
rawContribution = jpBet + floor(totalBet × 0.05)
contribution    = max(1, floor(rawContribution / 10))
```

This contribution is split across the 4 tiers by weight.

Center jackpot grows independently:
```
rawIncrement    = jpBet + floor(totalBet × 0.02)
centerIncrement = max(1, floor(rawIncrement / 10))
```

`totalBet = bet × activeCards`

#### Hit Roll (Win Check)

Every spin rolls for a jackpot win regardless of whether a contribution occurred.  
Roll = random integer 0–999,999.

```
betScale = max(1, floor(totalBet / 20))
```

| Tier  | Base Chance (per million) | At betScale=1 | At betScale=5 |
|---|---|---|---|
| Grand | 1 | 0.0001% | 0.0005% |
| Major | 4 | 0.0004% | 0.002%  |
| Minor | 14 | 0.0014% | 0.007%  |
| Mini  | 80 | 0.008%  | 0.04%   |

When a tier is hit: the full pool value is paid out, and the pool resets to its initial value plus a random bonus (0–119).

#### `jackpot_win` payload (in PLAY response)

```json
{
  "tier":   "grand",
  "type":   0,
  "payout": 55249
}
```

`type` values: Grand=0, Major=1, Minor=2, Mini=3.

---

## Frontend Shim (index.html patches)

Because the game was built to run inside a full lobby app, `index.html` contains a JavaScript shim that replaces all lobby/network dependencies with local stubs. The shim runs before the game engine loads and repeats every 100ms.

### What the shim provides

| Stub | Purpose |
|---|---|
| `SS.Common.GameEnvironment` | Game config: language, server hosts, screen orientation |
| `SS.Network.LobbyClient.Instance` | Lobby socket stub (always "connected") |
| `GetJPSystem` | JP polling stub that calls local `/command` endpoint |
| `GetLobbySystem` | Marquee signal stub |
| `GetUserClient` | Purchase / analytics stub (all no-ops) |
| `SS.Common.GameEnvironment.ProjectSetting.Modules.BingoKing.ServerHOST` | Forced to `{window.location.host}/fish.chrismoney19.com9550` |
| `JSUtility.FullScreen.IsFullScreen` | Patched to not crash if `document` is unavailable |

### Network patches (GameNetwork prototype)

| Patch | Purpose |
|---|---|
| `CreateConnection` | Initializes `m_dicSocketBroadcast` (prevents null crash) |
| `SendCmd` / `SendCmdButNoRetry` | Records `cid → cmdName` mapping |
| `OnPackageReturn` | Resolves `cmdName` from the `cid` map if server echo is missing |
| `BingoMachineHost.InitInternet` | Forces `m_isSocketConnect = false` (HTTP-only mode) |

### Game bundle patches (assets/main/index.js)

| Patch | Purpose |
|---|---|
| `e.prototype.CheckJP` | Removed hard-coded `"PLAY" == t` guard so the center jackpot display updates on **JOIN_GAME** as well as **PLAY** responses |
| `BingoTable.ShowBingoTable` | Remaps internal line IDs 7/8/9 to display IDs 15/16/17 so top-bar pattern highlights match the card UI |

### Lobby redirect (SSLobby/index.html)

The lobby index immediately redirects to the game:
```
location.replace("../../../Game/S152-BingoKing/7147.0/web-mobile/index.html")
```

---

## Configuration

All configuration is via environment variables (defaults shown):

| Variable | Default | Description |
|---|---|---|
| `HOST` | `127.0.0.1` | Server bind address |
| `PORT` | `8080` | Server port |
| `STATIC_ROOT` | project root | Base directory for static file resolution |

Example:
```bash
PORT=3000 HOST=0.0.0.0 npm start
```

---

## Known Limitations

| Limitation | Notes |
|---|---|
| **In-memory state only** | Session balance, round counter, and jackpot values reset when the server restarts |
| **Single-server, single-process** | No clustering or persistence layer |
| **Jackpot state shared across all sessions** | All players in the same process share one jackpot pool |
| **No real-money logic** | `entries` is a fictional coin balance; no payment processing |
| **Remote asset fallback requires internet** | If a static asset is missing locally and the server has no internet, it returns 404 |
| **Fixed card layouts** | Default card numbers are hard-coded; the client can override them via `all_card_number` in each command |

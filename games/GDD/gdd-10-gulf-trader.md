# GDD 10 — Gulf Trader / تاجر الخليج

**Game ID:** `gulf-trader`  
**Arabic Name:** تاجر الخليج  
**English Name:** Gulf Trader  
**Icon:** 🐪 (final icon: a brass compass over a desert-trade board)  
**Version:** 1.8
**Date:** 2026-12-08  
**Studio:** Aldoolab  
**Platform:** Sahara Play / صحراء بلاي  
**Engine:** Svelte 5 flat 2D board (CSS/SVG/DOM) — no 3D engine required  
**Target Age:** 8–12  
**Subject:** Strategy, money management, mental arithmetic  

> **Trademark note:** Gulf Trader is an original board-trading game *inspired by* the property-trading genre. It does not use the Monopoly name, board layout, card text, tokens, or any other trademarked elements.

---

## 1. Elevator Pitch

Four traders set out from the old port with a bag of riyals and a caravan. Travel a loop around a Gulf trading map, **buy** souqs, palm groves, pearl banks, and forts, **upgrade** them from a simple stall to a bustling souq quarter, and **collect fees** from every trader who lands on your property. Draw **Majlis cards** for surprises, survive sandstorms, and out-trade your rivals. The last trader standing — or the richest after the final round — wins.

## 2. Game Identity

| Field | Value |
|-------|-------|
| **Genre** | Family board trading / light strategy |
| **Play Modes** | Single-player vs 1–3 bots; online private invite or public fixed-action rooms (2–4 players, mixed human/bot seats); read-only spectators |
| **Online Feasible** | Yes — server-authoritative turn-based rooms; private invite codes or optional public lobby; no chat/free-form interaction (§11) |
| **Estimated Effort** | Large |
| **Session Length** | Quick Match 8–12 min; Classic 15–25 min |
| **Accessibility** | Tap-only play, ≥ 64 px touch targets, large numerals, color-blind-safe family colors (icon + color coding) |

### 2.1 GameConfig Contract

```ts
export const gulfTraderConfig: GameConfig = {
  id: 'gulf-trader',
  name: 'تاجر الخليج',
  nameEn: 'Gulf Trader',
  icon: '🐪',
  supportsSingle: true,
  supportsLocal: true,
  supportsPractice: true,
  supportsDaily: false,
  supportsOnline: true, // private invite or public fixed-action rooms + spectators
  gameKey: 'GulfTraderGame',
  disableTextSelection: true, // shared play shell; prevents accidental selection on rapid clicks
  preloadAssets: [],
};
```

---

## 3. Theme & Narrative

The year is long before the age of oil. You are a young trader whose family owns a small caravan. The **Grand Bazaar Season** has begun: a great trading circuit linking a port, an oasis, a frankincense wadi, and a fort town. Every location on the circuit can be bought, developed, and earned from.

Winning is not about luck alone — the best trader **counts money quickly**, **plans routes**, and **knows when to buy and when to save**.

### 3.1 Setting Details

- **Era:** Pre-modern Gulf, trading-season time.
- **The circuit:** A stylized map loop connecting four regions: **Port** (ميناء), **Oasis** (واحة), **Frankincense Wadi** (وادي اللبان), **Fort Town** (بلدة القلعة).
- **Players:** 2–4 trader tokens — camel, dhow, falcon, and palm — each with a distinct color and icon.
- **Currency:** Riyals (whole numbers only in v1; no decimals to keep mental math fast for kids).

---

## 4. Learning Objectives (secondary, organic)

| Skill | In-game action |
|---|---|
| **Money arithmetic** | Count change, sum fees, compare prices vs. savings. |
| **Mental math under time pressure** | Quick Match turn timer keeps calculations snappy. |
| **Estimation & planning** | Decide whether to buy now or save for an upgrade. |
| **Basic probability intuition** | Dice and card draws teach "likely vs. unlikely" naturally. |
| **Social skills** | Turn-taking, winning and losing gracefully. |

The game is entertainment-first; learning emerges from play rather than drills.

---

## 5. Core Loop

1. On your turn, **roll the dice** (tap the dice) and your token walks around the circuit.
2. Resolve the landed space:
   - **Unowned property** → buy at the listed price, or decline to open an auction for all players.
   - **Owned by you** → option to upgrade (if you own the full family).
   - **Owned by rival** → pay the fee shown on the tile.
   - **Majlis card** → draw a card and follow it.
   - **Jail** → just visiting; safe, with no penalty.
   - **Go to Jail** → move directly to Jail, collect no Port profit, and miss the next turn.
   - **Oasis** → rest; nothing happens (safe space).
3. Passing or landing on the **Port** (start) earns a **caravan profit** of 200 riyals.
4. Turns rotate. Play ends by mode rules (§6).

---

## 6. Win / Lose Conditions

| Mode | End condition | Winner |
|---|---|---|
| **Quick Match** | After 12 full rounds, or when only one trader has money | Highest **net worth** (cash + property value + upgrades) |
| **Classic** | When only one trader remains solvent | Last trader standing |

- **Bankruptcy:** If you cannot pay a fee even after the game auto-sells your upgrades and properties at half price, you are out; your properties return to the bank.
- **No player elimination shame:** eliminated traders become "spectator camels" cheering from the sideline — friendly, not punishing.

---

## 7. Mechanics

### 7.1 The Board (28 spaces)

A compact loop — smaller than classic 40-space boards — so matches stay short. The four corners always keep fixed special roles, and the top-right corner is always the negative **Go to Jail** space. Indexes below are zero-based to match `BOARD`.

| Index | Space | Notes |
|---|--------|-------|
| 0 | **الميناء / The Port** | Start corner. Passing or landing pays 200 riyals caravan profit. |
| 1, 2, 4, 6 | **Pearl Diving properties** | Cheapest family. Community at 3 and Opportunity at 5 give this side two cards. |
| 7 | **السجن / Jail** | Corner. Just visiting; safe, no penalty. |
| 8, 9, 12, 13 | **Oasis & Dates properties** | Road Repairs fee at 10 (−50); Community at 11 gives this side one card. |
| 14 | **اذهب إلى السجن / Go to Jail** | Top-right negative corner. Move to 7, no Port profit, miss next turn. |
| 15, 16, 18, 20 | **Frankincense Trade properties** | Opportunity at 17 gives this side one card; Market Fee at 19 charges 75. |
| 21 | **واحة الراحة / Oasis Rest** | Safe Free-Parking-equivalent corner; nothing happens. |
| 22, 24, 26, 27 | **Fort & Sea properties** | Most expensive family. Opportunity at 23 and Community at 25 give this side two cards. |

The six card spaces use the familiar **2 / 1 / 1 / 2** side distribution: three Opportunity (5, 17, 23) and three Community (3, 11, 25). Deck contents remain unchanged.

There is no random auction space. Declining an unowned property immediately opens an auction for that same property; every active trader, including the player who declined, may bid. If everyone passes, it remains unowned.

### 7.2 Property Families & Prices

Eight color families of **two properties each**, with two different families on every side. Owning both properties in a color family unlocks upgrades. Names, prices, and fees remain unchanged.

| Side | Family | Properties | Buy price | Base fee |
|---|---|---|---|---|
| Bottom | 🟤 **Pearl Diving** (الغوص) | Pearl Bank, Diver's Rest | 60–70 | 6–7 |
| Bottom | 🩵 **Harbor** (المرسى) | Oyster Dock, Captain's Berth | 85–100 | 9–12 |
| Right | 🩷 **Oasis & Dates** (الواحة) | Palm Grove, Date Press | 100–115 | 10–12 |
| Right | 🟠 **Caravan Rest** (استراحة القوافل) | Well House, Caravanserai | 130–140 | 14–16 |
| Top | 🔴 **Frankincense Trade** (اللبان) | Resin Field, Drying Yard | 140–150 | 14–15 |
| Top | 🟡 **Incense Road** (طريق البخور) | Packer's Stall, Incense Road | 165–180 | 17–20 |
| Left | 🟢 **Fort Town** (بلدة القلعة) | Watchtower, Fort Gate | 180–200 | 20–23 |
| Left | 🔵 **Sea Trade** (التجارة البحرية) | Harbor Chain, Governor's Quay | 220–240 | 26–30 |

### 7.3 Upgrades

Three upgrade tiers per property, only if you own the whole family:

| Tier | Name | Cost | Fee multiplier |
|---|---|---|---|
| 1 | بيت / House | 50 | ×2 |
| 2 | فرع / Branch | 100 | ×4 |
| 3 | سوق / Souq Quarter | 150 | ×7 |

Upgrade costs are uniform so children can plan easily. After resolving a roll, a dedicated **البناء / Build** panel lists every eligible property in completed families, its next building, and its cost. Buttons remain visible but disabled when cash is insufficient.

### 7.4 Majlis Cards (original, culturally positive)

Two small decks, 10 cards each. Examples:

**Opportunity (فرصة):**
- "A sailor pays you 50 riyals for guiding his dhow to harbor." (+50)
- "Your falcon wins the race! Collect 75 riyals." (+75)
- "A sandstorm scattered your caravan. Pay 40 riyals for repairs." (−40)
- "Move forward to the nearest Frankincense property."

**Community (مساعدة):**
- "The neighborhood shares dates at the majlis. Collect 20 riyals from each player." (+20 each)
- "You helped repair the well. Advance to the Oasis." (move)
- "Pay 30 riyals toward the new fort gate." (−30)
- "Grandmother's blessing: your next fee is waived." (shield)

No card ever eliminates a player outright; swings stay modest (±100 riyals max).

### 7.5 Economy Tuning

- **Starting money:** 600 riyals per trader.
- Total property value ≈ 2,200; total upgrade cost per family ≈ 1,800 for all three tiers on all four properties — enough sinks that money circulates.
- Target: a Quick Match leader should reach ~1,200–1,800 net worth by round 12.

### 7.6 AI Opponents

Three personalities, all reading the same public game state (no cheating):

| AI | Behaviour |
|---|---|
| **قاسم / Qasim the Cautious** | Buys only below 120 riyals, upgrades late, keeps 200+ reserve. |
| **مريم / Mariam the Merchant** | Buys almost everything, upgrades aggressively, bids high at auctions. |
| **سالم / Salem the Sailor** | Balanced; upgrades only full families; bids modestly. |

### 7.7 Difficulty Progression (single-player campaign)

| Stage | Opponents | Mode | Twist |
|---|---|---|---|
| 1 | Qasim | Quick | Tutorial prompts on |
| 2 | Salem | Quick | — |
| 3 | Mariam | Quick | Higher fees on Fort & Sea family |
| 4 | Qasim + Salem | Quick | — |
| 5 | Mariam + Salem | Classic | Full game |

### 7.8 Lobby & Match Setup

Every match — local or online — starts in a shared **lobby screen** with four seats around a mini board preview. Each seat is one of three states:

| Seat state | Meaning |
|---|---|
| **Human** | A real player occupies the seat (the host, a pass-and-play player, or a remote guest). |
| **Bot** | Filled with an AI personality (§7.6) — host picks Qasim, Mariam, or Salem per seat. |
| **Open** | Waiting for a real player to join. |

**Setup flow:**

1. Host picks mode (Quick / Classic) and configures the four seats: tap a seat to cycle **Open → Bot → Closed** (closed = fewer than 4 players).
2. **Local match:** bots play themselves; start anytime with at least 2 active seats.
3. **Online match:** the host chooses **Public** or **Private**. Private rooms use a **random, non-sequential 6-character invite code**. Guests automatically receive a fixed guest nickname, token, and Open seat. Only the host can configure seats or start.
4. **Rooms you can join:** the online lobby lists all public waiting rooms plus private rooms already joined by this device. Public rooms join with one click and no code. A persistent random device key supports room history and reconnection; no account or personal identifier is collected.
5. **Watch:** spectators with a valid invite can watch a private room if the host allows it. Public rooms may be watched under the same host setting. Public watching is also available for a server-hosted **bot-only exhibition**. Spectators are read-only, capped at eight, and see a clear "spectator" badge.
6. The match starts when the host taps **Start** with ≥ 2 active seats. New players join only while the room is waiting; otherwise they may watch.

**Mid-game rules:**

- **Disconnect:** the player's `connected` flag becomes false without changing ownership or turn order. Rejoining with the same device key restores the same seat. An empty private room expires after 10 minutes.
- **Planned:** automatic bot takeover, bot → human takeover between rounds, and host migration remain future work; they are not claimed as shipped behavior.
- **Emotes:** if online reactions are added, only preset emoji/phrases are allowed — never free text (§11).

---

## 8. Controls

| Input | Action |
|---|---|
| **Tap dice** | Roll and move. |
| **Tap Buy / Skip buttons** | Resolve unowned property. |
| **Tap Upgrade** | Buy next tier (when available). |
| **Tap End Turn** | Finish turn after resolution. |
| **Tap property tile** | Inspect price, owner, fee table. |
| **Tap + / − at auction** | Adjust bid; tap gavel to confirm. |

All interactions work with mouse and touch; hot-seat mode hides other players' hands (there are none — all state is public, so pass-and-play is trivially safe).

---

## 9. UI / Feedback

### 9.0 Visual Direction (richup.io-inspired)

The presentation follows the visual language popularized by [richup.io](https://richup.io): a **flat, dark-mode, top-down board** with bold saturated tiles. Style is inspired by, never copied — all art is original and procedural, and all content stays Gulf-themed per §3.

- **Backdrop:** deep charcoal-navy page background; the board floats centered on it with a soft drop shadow.
- **Board:** an 8×8 grid forms a 28-space square loop of flat **rounded-rectangle tiles**, viewed straight from above. No 3D perspective, no textures, no gradients on tiles — flat color fills only.
- **Tile coding:** every side contains two color families. Bottom = brown Pearl `#9A6B4F` + light-blue Harbor `#38BDF8`; right = pink Oasis `#EC4899` + orange Caravan `#FB923C`; top = red Frankincense `#EF4444` + yellow Incense `#FACC15`; left = green Fort `#22C55E` + dark-blue Sea `#1E40AF`. Port is red, Jail grey, Go to Jail police blue, Oasis Rest green, Majlis cards purple, and fee tiles coral. Icons duplicate the color coding, and dark tiles use white text for contrast.
- **Ownership:** owned tiles have a thick player-color inset border plus a corner badge containing the owner's token. Each player panel also shows a family-colored chip for every owned property, with the building icon after an upgrade. Ownership never relies on the border alone.
- **Center stage:** the middle of the board is open space. It holds the **big dice** (large rounded white cubes, tumbling animation on roll) and doubles as the popup stage for Majlis cards, purchase dialogs, build controls, and auction panels — events appear in the center, not at screen edges.
- **Tokens:** simple flat colored discs with a white animal glyph (camel, dhow, falcon, palm) — readable at a glance, no 3D models.
- **Deed cards:** tapping any property opens a richup-style deed card: dark rounded card, family-color header with the property icon, name in large white type, and a colored footer strip showing upgrade pips (house/branch/souq icons) and the fee table.
- **Typography:** one geometric rounded typeface, large numerals, generous whitespace — minimal chrome, no ornamental frames.
- **Motion:** dice tumble for 700 ms with faces cycling every 80 ms, then settle with a 220 ms spring bounce. Tokens hop one tile every 120 ms rather than teleporting. Other UI uses quick springy easing (150–250 ms). Reduced-motion preferences shorten CSS animation to 1 ms.

### 9.1 Layout

- **Center:** flat 2D board loop; dice and event popups live in the board's open middle.
- **Corners of the board:** the four players' panels (avatar disc, name, cash) sit just outside each board corner, richup-style — the active player's panel glows in their color.
- **Bottom bar (mobile: bottom sheet):** active player's cash, dice button, and context actions (Buy / Skip / Build / End Turn).
- **Side strip (desktop only):** compact ledger of all players' cash and property counts — all state is public.
- **Card overlay:** Majlis cards appear in the board center as a large flat illustrated card with one-tap dismiss.

### 9.2 Feedback Rules

- **Purchase:** the tile gains a thick owner-color border and owner-token badge; a matching property chip appears in the buyer's panel.
- **Fee paid:** coin chips fly in an arc from payer panel to owner panel; owner disc does a happy hop (squash-and-stretch).
- **Upgrade:** the Build panel names the next tier and cost; the tile icon swaps from house → branch → souq with a spring pop.
- **Go to Jail:** token moves to the Jail corner, the police tile pops, and a lock badge remains on the player panel until the skipped turn resolves.
- **Bankruptcy:** token disc gently slides to the sideline and desaturates; sympathetic oud phrase — never mocking.
- **Win:** confetti burst over the board center, victory fanfare, net-worth breakdown as a flat results card.

### 9.3 Readability

- Every property tile shows its price as a large numeral; fees live on the deed card.
- Family color is duplicated as a **corner pattern** (dots, stripes, waves, diamonds) for color-blind players.
- Dark board + bright tiles keeps contrast high on cheap tablet screens, indoors and in sunlight.
- Arabic-first UI (RTL board labels); English via the platform language toggle.

---

## 10. Audio

All audio procedural via Web Audio API (no external assets), matching the established engine pattern (`setMuted/getMuted/playMusic/stopMusic/playSfx/dispose`).

| Event | Sound |
|---|---|
| Dice roll | Two wooden clicks + rattle |
| Token steps | Soft camel-foot thuds (one per space) |
| Purchase | Coin pour + scroll unfurl |
| Fee received | Coin clinks + rising oud pluck |
| Upgrade | Sand puff + hammer taps |
| Majlis card | Paper slide + chime |
| Go to Jail | Short wooden knock |
| Auction gavel | Wood knock |
| Win / lose | Short oud fanfare / gentle phrase |
| Background music | Calm majlis oud-and-rahmani loop; slight tempo lift in the final 3 rounds |

---

## 11. Safety & Compliance

- **No chat, custom nicknames, messages, or free-form reactions.** Clients send only validated game actions and invitation codes; no communication channel exists between players.
- **Private rooms** use random, non-sequential invite codes. **Public rooms** are optional and limited to this fixed-action, server-authoritative game. The server limits clients to 20 messages/second and every player can leave instantly.
- Server-assigned nicknames (`المضيف`, `ضيف N`) and fixed tokens reveal no identity. A random device key is used only for room history/reconnection; no personal identifier is collected.
- Four player seats plus at most eight spectators per room. Spectators are read-only and can be disabled by the host.
- No ads inside gameplay.
- All state is public — no hidden-information bullying vectors.
- Friendly elimination framing ("spectator camel"); no mocking audio or visuals.

---

## 12. Monetization

- Core game free (single, local, campaign).
- Optional future pack: new board circuits (e.g., a Salalah khareef board, a Kuwait pearling board) and cosmetic token skins.
- Ads only on adult-facing website pages, never in-game.

---

## 13. Technical Notes

### 13.1 Stack

- **Logic:** pure TypeScript in `website/src/lib/games/gulf-trader/GulfTraderLogic.ts` — full game state machine, no rendering imports; fully unit-testable and shared by local and online play.
- **Presentation:** flat 2D board built with **Svelte 5 + CSS/SVG** (no Babylon.js — a top-down flat board is lighter, sharper, and cheaper on Tier-1 tablets than a 3D scene). All visual values (palette, tile colors, spacing, animation timings) live in a typed `VisualConfig` object — the richup-style look is tuned in one place.
- **Audio:** `GulfTraderAudio.ts` procedural Web Audio engine.
- **Local wrapper:** `GulfTraderGame.ts` (logic + audio + callbacks), `GulfTrader.svelte` component, `/play/gulf-trader` route branch.
- **Online wrapper:** `OnlineGulfTraderGame.ts` presents the same actions to the UI, but sends validated intents to Colyseus. `server/GulfTraderRoom.ts` owns authoritative rules and server-driven bots; `server/catalog.ts` controls private discovery; `server/index.ts` provides HTTP health/room/invite endpoints.
- **Transport:** Colyseus 0.18 over WebSockets. The server broadcasts full `roomState` snapshots plus `gameEvent` events; clients never submit state. Matchmaking HTTP uses `/matchmake/`, sockets use `/colyseus/`, and catalog APIs use `/api/online/`.

### 13.2 Procedural Assets

- Board: CSS-grid tile loop — rounded rectangles with flat fills and inline emoji icons (port, palm, pearl, fort, dhow, falcon, camel, dice, cards, jail, police).
- Tokens: colored discs with emoji glyphs; upgrade pips as small building icons on tiles.
- Cards: Svelte-rendered flat panels, no image files.
- Palette tokens: backdrop `#171A26`, board well `#1F2433`, Pearl `#9A6B4F`, Harbor `#38BDF8`, Oasis `#EC4899`, Caravan `#FB923C`, Frankincense `#EF4444`, Incense `#FACC15`, Fort `#22C55E`, Sea `#1E40AF`, cards `#A78BFA`, Port `#EF4444`, Jail `#64748B`, Go to Jail `#2563EB`, Oasis Rest `#22C55E`, text `#F8FAFC`. All values and motion timings are tuned in `VisualConfig`.

### 13.3 Data Contract

```ts
export interface GulfTraderLevelConfig {
  mode: 'quick' | 'classic';
  rounds: number;            // quick mode only
  aiPersonalities: ('qasim' | 'mariam' | 'salem')[];
  startingMoney: number;
  caravanProfit: number;     // default 200
  turnTimerSeconds: number;  // 0 = off
}

export interface PropertyDef {
  id: string;
  family: 'pearl' | 'harbor' | 'oasis' | 'caravan' | 'frankincense' | 'incense' | 'fort' | 'sea';
  nameAr: string;
  nameEn: string;
  price: number;
  baseFee: number;
  boardIndex: number;
}

export type SeatState =
  | { kind: 'open' }
  | { kind: 'closed' }
  | { kind: 'bot'; personality: 'qasim' | 'mariam' | 'salem' }
  | { kind: 'human'; playerId: string; nickname: string; token: 'camel' | 'dhow' | 'falcon' | 'palm' };

export interface LobbyConfig {
  mode: 'quick' | 'classic';
  seats: [SeatState, SeatState, SeatState, SeatState];
  online: boolean;            // false = local pass-and-play + bots
  roomCode?: string;          // online only: random 6-char, non-sequential
  fillOpenSeatsWithBotsAfterRound?: number; // default 2 (host-toggleable)
}
```

### 13.4 Testing

- 26 logic unit tests cover: 28-space board integrity, fixed corners at 0/7/14/21, six cards in the 2/1/1/2 side distribution with three cards per deck, dice/movement wrap-around, fixed board fees, buy/fee transactions, full-family house and branch upgrades, bankruptcy auto-sell, Go to Jail movement without Port profit and turn-skip, declined-purchase auctions, Majlis card effects, Quick Match scoring, bot solvency, and lobby seats.
- E2E smoke test: load `/play/gulf-trader`, start Quick Match with the default 1 human + 1 bot, verify the 28th tile and player panels, verify dice settle after tumbling, complete a purchase or declined-purchase auction, end the turn, and assert zero console errors.
- Server integration tests create a private host room, join a guest and invited spectator, reject another seat's turn, synchronize a real roll, disconnect/reconnect the guest, verify private catalog isolation, join a public room without a code, and spectate a public bot exhibition.
- Multi-browser E2E covers a private host/guest/spectator roll plus a public room appearing to a new browser and joining with one click, without console errors.
- Rollout: local + bots, private rooms, public fixed-action rooms, and spectators are implemented. Automatic bot takeover, mid-game human takeover, host migration, accounts, persistent rooms across server restarts, and Redis scaling remain future work.

---

## 14. Changelog

| Version | Date | Notes |
|---------|------|-------|
| 1.0 | 2026-12-08 | Initial GDD for Gulf Trader / تاجر الخليج. |
| 1.1 | 2026-12-08 | Visual direction changed from Babylon.js 3D diorama to a flat 2D dark-mode board inspired by richup.io (§9.0); content, mechanics, and economy unchanged. Engine, UI, and technical notes updated accordingly. |
| 1.2 | 2026-12-08 | Added lobby & match setup (§7.8): mixed human/bot seats, invite-code rooms, add-bot-anytime, disconnect bot takeover, host migration. Safety section strengthened (no public matchmaking). LobbyConfig data contract and rollout plan added. |
| 1.3 | 2026-12-08 | v1 implemented and shipped (local + bots): `GulfTraderLogic.ts` pure rules engine (25 logic unit tests plus 7 audio tests), `GulfTraderAudio.ts` procedural audio, flat 2D board UI per §9.0, lobby with seat cycling and Quick/Classic toggle, auction, upgrades, Majlis cards, E2E smoke test. Doubles grant an extra roll (max 2). Online rooms deferred to v2 per §13.4 rollout. |
| 1.4 | 2026-12-08 | Standardized the board: fixed Port/Jail/Go-to-Jail/Oasis corners at 0/6/12/18, property sides reordered cheap-to-expensive, and top-right is always negative. Jail replaces the Sandstorm space; sandstorms remain only as card text. The random Auction space was removed — declining a purchase now auctions that property. Adopted the standard brown/light-blue/orange/dark-blue color ladder. Added 700 ms dice tumble, 220 ms settle, and 120 ms tile-by-tile token hops. Tests updated for all new rules. |
| 1.5 | 2026-12-08 | Expanded to 28 spaces on an 8×8 grid. Added the standard six-card 2/1/1/2 side distribution (three Opportunity and three Community) and two fixed fee spaces. Renamed upgrades to House/Branch/Souq and added a clear end-of-turn Build panel with costs and insufficient-funds states. Ownership now uses thick player-color borders, owner-token badges, and property chips on player panels. Added 26 focused logic tests. |
| 1.6 | 2026-12-08 | Reorganized the 16 properties into eight two-property color families: brown/light-blue on the bottom, pink/orange on the right, red/yellow on top, and green/dark-blue on the left. Every side now contains two colors, matching the familiar board-game ladder. Names, prices, fees, and upgrade costs are unchanged; owning either complete two-property family unlocks its buildings. Added logic and palette regression coverage. |
| 1.7 | 2026-12-08 | Added the Colyseus online foundation: server-authoritative private rooms, six-character invites, guest seat assignment, host-only setup, private per-device room discovery, invited read-only spectators, host spectator toggle, reconnect presence, and a public bot-only exhibition. Added server integration and three-browser E2E coverage. No public human-room directory, chat, accounts, host migration, or automatic mid-game takeover is shipped. |
| 1.8 | 2026-12-08 | Added optional public rooms: hosts choose Public or Private; public waiting rooms are visible to everyone and join with one click, no invite code. Safety remains fixed server-assigned nicknames/tokens, validated game actions only, no chat or reactions, 20 messages/second, seat/spectator limits, and instant leave. Added code-less integration and browser tests; online mode is now listed in catalogue metadata. |

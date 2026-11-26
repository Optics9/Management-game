# Design Log: Gritty Frontier Space Outpost Sim

Running record of decisions, made one step at a time.

## Vision
Long-term, serious, solo management sim. You run a trading outpost on a frontier
trade route. The main gameplay is a **visual loop of ships** carrying out your
plans: NPC visitors plus your own fleet. Tone: gritty frontier.

## Decisions so far

| Area | Decision |
|---|---|
| Platform | Browser, TypeScript, Vite |
| Architecture | Sim separate from rendering; fixed tick; seeded RNG; pause and speed controls |
| Visual style | Stylised vector/shader look: glowing, gritty industrial shapes |
| Art source | Procedural / code-drawn, no external assets |
| Camera | Pan and zoom over one continuous map, from sector down to a single docking bay |
| Control model | Policies and plans that ships follow, plus direct orders |
| Ships | NPC visitors and the player's own fleet |
| Outpost policies | Dock fees/tariffs, buy/sell orders with price limits, docking priority rules, stock targets/reserves (all four; phased in, fees and orders first) |
| Own fleet | Standing routes/roles that repeat automatically, with manual override via one-off orders |
| NPC ships | Policies only; no direct orders to NPCs |
| Goods | ~12 goods in 3 tiers: raw -> processed -> manufactured |
| Price model | Faction-driven: faction needs, wars and embargoes are the main price drivers; local stock is a secondary factor |
| World scope | A handful (5-10) of simulated neighbour stations and mining sites with their own stock; visitors travel between them |
| Factions | 4: Corporate conglomerate, Frontier settlers/miners' guild, Military/patrol authority, Smugglers/pirate syndicate |
| Faction relations | Per-faction reputation with trade-offs: favouring one costs standing with its rivals; standing affects prices, traffic and access |
| Station building | Free-form modular building around a core; layout affects traffic flow and ship paths |
| Modules (v1) | Docking bays (small/medium/large), storage/warehouses, production (refinery, factory, hydroponics), utilities (power, life support, repair dock, fuel depot) |
| Failure model | Wear, breakdowns and repair crews: modules degrade and need maintenance capacity |
| Fleet roles | All of: hauler, miner/harvester, escort/patrol, tug/repair/utility. A large catalogue of ship hulls, each with different slot types and counts (cargo, weapons, mining, utility, etc.), so ships suit different jobs (e.g. cargo-heavy hulls for hauling, weapon-heavy hulls for security). Any hull can be fitted for any job, but relevant slots make it better |
| Fleet acquisition | Buy hulls and refit modules; building ships at your own shipyard is also supported but very expensive (late game). Rare, unique modules can be found (discovery mechanic still to define) |
| Crews | None modelled; ships need fuel and maintenance only |
| Rare modules | Found via exploration missions (risky, can fail) and blueprint research (recover fragments, research in a lab module) |
| Progression | Campaign and sandbox together: an optional story/mission spine, but the player can ignore it and play freely; outpost grows through tiers |
| Difficulty | Selectable at game start (punishment level, including whether bankruptcy is final) |

## Open steps (to be decided in order)
1. ~~Visual foundation~~ (decided above)
2. ~~Control model~~ (decided above)
3. ~~Economy~~ (decided above; exact goods list and faction needs still to define)
4. ~~Station modules and infrastructure~~ (decided above)
5. ~~Player fleet and logistics~~ (decided above; module-discovery mechanic still to define)
6. ~~Progression, events, factions~~ (decided above; campaign content and event list still to write)

## Next: build
Planning is complete at the headline level. Suggested build order:
1. M1: Vite + TypeScript scaffold, fixed-tick sim, pan/zoom canvas, one station with a few bays, ships that arrive, dock, trade and leave.
2. M2: Goods, factions-driven prices, neighbour stations.
3. M3: Modular building, policies, P&L.
4. M4: Own fleet, slots and refits, wear and repair.
5. M5: Exploration, blueprint research, campaign layer, difficulty settings.

## Progress
- **M1 done:** visual loop of NPC ships docking and trading, amber/teal vector look, pan/zoom, HUD, tests.
  Known simplifications: one fixed dock fee, no collision avoidance between ships, the economy is a placeholder
  (free ore-to-fuel refinery makes credits inflate quickly; to be rebalanced in M2).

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

## Open steps (to be decided in order)
1. ~~Visual foundation~~ (decided above)
2. ~~Control model~~ (decided above)
3. Economy: goods list, price model
4. Station modules and infrastructure
5. Player fleet and logistics
6. Progression, events, factions

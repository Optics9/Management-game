# Cinder Reach

A long-term, serious management sim about running a trading outpost on a gritty space frontier.
You watch ships fly the trade lanes, queue, dock, trade and leave. See [DESIGN.md](DESIGN.md) for the plan.

## Status: M1 (the visual loop)

- Fixed-tick simulation (`src/sim`), separate from the canvas renderer (`src/render`)
- One outpost with 5 docking bays (2 small, 2 medium, 1 large)
- NPC ships arrive on three lanes, queue, get assigned a suitable bay, swing round the orbit lane,
  dock, trade ore or fuel, back out and leave
- Placeholder refinery turns ore into fuel; prices follow stock levels
- Pan and zoom camera, speed controls, station log, click a ship to inspect it

## Run

```bash
npm install
npm run dev      # http://localhost:5173  (add ?seed=123 for a reproducible run)
npm test         # simulation tests
npm run build
```

Controls: drag to pan, scroll or pinch to zoom, click a ship to select, `Space` pause, `1`-`4` speeds, `Esc` deselect.

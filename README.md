# flight-globe

A WebGL globe (via [cobe](https://github.com/shuding/cobe)) visualizing every
logged flight as an airline-colored arc, with year + airline filters.

## Data

`public/flights.json` is generated from the Obsidian flight notes by a script in
the obsidian-tools repo:

```bash
node ~/Projects/obsidian-tools/flights-globe-data.js   # or: npm run data
```

It reads `50_Resources/Travel/Flights/*.md`, joins each IATA code to a lat/lng
(table lives in the generator), and emits airports + flight arcs + filter meta.

## Develop

```bash
npm install
npm run dev        # vite dev server
npm run build      # production build → dist/
```

Requires a browser with WebGL (any real browser; headless Chromium has it disabled).

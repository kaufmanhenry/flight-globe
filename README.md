# flight-globe

A WebGL globe (via [cobe](https://github.com/shuding/cobe)) visualizing every
logged flight as an airline-colored arc. Live at **https://flights.kaufman.io**.

- Year + airline filters, with airline logo chips in the legend
- Click or hover an arc for route details; click an airport for its visits
- Insights panel: flights by year, top routes, busiest airports, longest flights
- Drag to spin, scroll / pinch to zoom, pause auto-rotation
- Mobile layout with filters in a bottom sheet

## Data

`public/flights.json` is generated from the Obsidian flight notes by a script in
the obsidian-tools repo:

```bash
npm run data       # node ~/Projects/obsidian-tools/flights-globe-data.js
```

It reads `50_Resources/Travel/Flights/*.md` (one note per leg), joins each IATA
code to a lat/lng (the `AIRPORTS` table lives in the generator), and emits
airports + flight arcs + filter meta. Notes with `status: cancelled` (booked but
never flown) are skipped. A new airport prints a warning until it is added to
`AIRPORTS`.

A new airline gets a hashed color automatically; for a brand color and logo, add
it to `AIRLINE_COLORS` / `AIRLINE_IATA` in `src/main.js` and drop the logo at
`public/logos/<IATA>.png` (252×75 from `https://pics.avs.io/252/75/<IATA>.png`).

## Develop

```bash
npm install
npm run dev        # vite dev server
npm run build      # production build → dist/
```

Requires a browser with WebGL (any real browser; headless Chromium has it disabled).

## Deploy

Cloudflare Pages project `flight-globe` (direct upload, not git-connected), served
at flights.kaufman.io:

```bash
npm run deploy     # vite build, then npx wrangler pages deploy dist
```

# flight-globe

A WebGL globe (via [cobe](https://github.com/shuding/cobe)) visualizing every
logged flight as an airline-colored arc. Live at **https://flights.kaufman.io**.

- Opens with a spin-in that settles on Boston (home, marked with a gold halo)
- Color by **Most flown** (default), **Year** or **Airline**: one arc per route; the
  first two use a single sky-blue ramp where brighter = more / more recent
- Atmosphere glow, a drifting starfield, and light pulses travelling along each
  route (more for busier routes; off under reduced motion)
- Headline mileage (Instrument Serif) with "× around the Earth"; follows the filters
- Year + airline filters: segmented year control and a logo-grid airline legend
- Click or hover an arc for route details; click an airport for its visits
- Upcoming flights as dashed arcs (toggle), with hollow rings for airports not yet visited
- Insights panel: flights by year, top routes, busiest airports, longest flight, upcoming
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
airports + flight arcs + filter meta. A new airport prints a warning until it is
added to `AIRPORTS`. The optional `status` field in a note's frontmatter:

| `status`    | Meaning                 | On the globe                                               |
| ----------- | ----------------------- | ---------------------------------------------------------- |
| *(none)*    | Flown                   | Solid arc; counts in every stat                            |
| `planned`   | Upcoming, maybe unbooked | Dashed, dimmer arc (Upcoming toggle); excluded from stats |
| `cancelled` | Booked but never flown  | Skipped                                                    |

After a planned flight is flown, delete its `status` line. The generator warns
about any `planned` note whose date has passed.

A new airline gets a hashed color automatically; for a brand color and logo, add
it to `AIRLINE_COLORS` / `AIRLINE_IATA` in `src/main.js` and drop the logo at
`public/logos/<IATA>.png` (252×75 from `https://pics.avs.io/252/75/<IATA>.png`;
LEVEL's `LL.png` was composed by hand since avs.io has none).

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

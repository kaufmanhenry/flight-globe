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
- Click a route or airport: the camera flies to it and a card lists the flights
- Flights panel: every flight as a sortable table (upcoming first); a row flies to its route
- Insights panel: month-by-year heatmap, top routes, busiest airports, longest flight, upcoming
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
| `planned`   | Upcoming, maybe unbooked | Not published (see Privacy); the app can still draw them as dashed arcs |
| `cancelled` | Booked but never flown  | Skipped                                                    |

After a planned flight is flown, delete its `status` line, ideally once you're
home, since that is what publishes the trip. The generator warns about any
`planned` note whose date has passed.

### Privacy

The site is public, so the generator publishes a deliberately coarse
`flights.json`: date, route, airline and miles for flights already flown.
**Upcoming flights and flight numbers are never published**; they stay in the
vault notes, along with confirmations, seats, prices and companions. Every page
and file is also served with `noindex` (meta tag + `public/_headers`), so the
site is shared by link rather than found by search; link previews still work.

A new airline gets a hashed color automatically; for a brand color and logo, add
it to `AIRLINE_COLORS` / `AIRLINE_IATA` in `src/colors.js` and drop the logo at
`public/logos/<IATA>.png` (252×75 from `https://pics.avs.io/252/75/<IATA>.png`;
LEVEL's `LL.png` was composed by hand since avs.io has none).

## Develop

```bash
npm install
npm run dev        # vite dev server
npm run build      # production build → dist/
```

Requires a browser with WebGL (any real browser; headless Chromium has it disabled).

## Share image

`public/og.jpg` (1200×630) is the link preview. It's composed from the live
globe, so regenerate it when the numbers change noticeably:

1. `npm run dev` and open `http://localhost:5173/#og` in a real browser.
2. Wait for the intro to settle; a **Download og.jpg** button appears.
3. Save it over `public/og.jpg` and deploy.

## Deploy

Cloudflare Pages project `flight-globe` (direct upload, not git-connected), served
at flights.kaufman.io:

```bash
npm run deploy     # vite build, then npx wrangler pages deploy dist
```

If your Wrangler login can see more than one Cloudflare account, set
`CLOUDFLARE_ACCOUNT_ID` in your shell first (`npx wrangler whoami` lists them).

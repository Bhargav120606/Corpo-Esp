# Dashboard (`frontend/`)

The investigator dashboard for Branch Shield Forensics. Vite, React and plain CSS. Fonts are bundled, so it runs without internet.

## Run it

Needs Node 20.19 or newer.

```
cd frontend
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves the production build |
| `npm test` | Checks the mock files against the contract, and tests the data layer |
| `npm run mock` | Writes the mock files again from `scripts/make-mock.mjs` |

## Live data and demo data

On load, the dashboard calls `GET /api/health` with a 2 second limit.

- **API is up:** every screen uses the live API. The top bar says "Live data".
- **API is down:** every screen uses the files in `public/mock/`. The top bar says "Demo data (API offline)".

In demo mode it checks for the API every 20 seconds, and when you return to the tab, then switches by itself. The browser console shows "connection refused" for each check while the API is down. That is expected.

If the API is up but one request fails, that panel shows an error. It does not fall back to demo data, because mixing made-up evidence with live evidence would mislead an investigator.

The API address is `http://localhost:8000`. To change it, copy `.env.example` to `.env` and set `VITE_API_URL`.

In demo mode:

- "Run analysis" is disabled.
- "Verify chain" checks that each item links to the one before it. The live API also hashes the raw logs again.
- "Download report" builds the Markdown in the browser.

## Where things are

| Path | Job |
|---|---|
| `src/api.js` | The only file that calls the backend. Has a live and a demo client with the same methods |
| `src/DataContext.jsx` | Current mode, the analysis run, and the `useResource` loading hook |
| `src/useRoute.js` | Hash routes such as `#/cases/CASE-001` and `#/alerts?detector=rule` |
| `src/format.js` | Labels, dates and severity order |
| `src/report.js` | Markdown report for demo mode |
| `src/views/` | One file per screen: `Overview`, `Cases`, `CaseDetail`, `Alerts` |

Components in `src/components/`:

| Component | Shows |
|---|---|
| `Header` | Product name, tabs, data mode and the "not verdicts" line |
| `Window` | The retro window panel that every section uses |
| `States` | Loading, error and empty messages |
| `StatTile`, `DetectorChart`, `RunAnalysis` | Overview panels |
| `CaseCard`, `SeverityBadge`, `ConfidenceBar` | Case list |
| `PersonCard` | One person of interest with reasons |
| `Timeline`, `SourceIcon` | Events by day, with filters by source |
| `EvidenceChain` | Hash table, copy button and chain check |
| `RelatedAlerts`, `DownloadReport` | Rest of the case screen |
| `AlertsTable` | Sortable alerts table |
| `ShowMore` | Opens long lists 40 rows at a time |
| `CaseReplay` | Empty placeholder for a later checkpoint |

## Add to it

- **New screen:** add a file in `src/views/`, register it in `VIEWS` in `src/App.jsx`, and add a tab in `Header.jsx`.
- **New log type:** add a label in `SOURCES` (`src/format.js`) and an icon in `SourceIcon.jsx`. Without these it still shows, with its raw name and a plain icon.
- **New detector type:** add a label in `DETECTORS` (`src/format.js`).

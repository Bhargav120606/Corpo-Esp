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

## ShieldOS (CP2)

`#/os` is a fake office desktop that puts every screen in a window. "Start investigation" on the intro opens it. All old addresses still work as full pages.

### Demo path (about 3 minutes)

1. Choose problem statement 1, then "Start investigation". Click to skip the start-up.
2. A note says that someone reported an email. Press "Open Mail".
3. Press "Inspect". Show the red link mismatch, SPF and DKIM, and the signal bars.
4. Press "Open campaign": 8 sent, 2 clicked, 1 reported.
5. Open the linked case, then "Watch the replay": the fake email, the click, then the intruder.
6. Back in Campaigns, press "Quarantine sender". The threat count goes down.
7. Open Notepad, tick the evidence, choose Clear, "File your call". The score shows 15 points for "Contained".

The "Demo guide" button opens the same steps one by one.

| Path | Job |
|---|---|
| `src/os/windowModel.js` | Window rules as plain functions: open, close, minimise, focus, move |
| `src/os/apps/registry.js` | The list of apps. Add a line here, a view in `views.js` and an icon in `AppIcon.jsx` |
| `src/os/links.js` | Turns an old address such as `#/cases/CASE-001` into an app, so old links open windows |
| `src/os/mailModel.js` | Link mismatch, folders, domain age. Also accepts small differences in the inspect answer |
| `src/story/pixel/cast.js` | Draws the office cast from each job. Names and jobs are a copy of `employees.csv` |
| `scripts/mock-mail.mjs` | The demo emails and campaigns. Run `npm run mock` after a change |

If the API has no mail or campaign endpoints yet, those apps show an empty list. In demo mode a quarantine lasts until the page is reloaded. A live quarantine is saved by the server in two files. To give the demo again, delete `output/quarantine.json`, then set `quarantined` back to `false` in `output/campaigns.json` or build that file again.

## Story mode

The address `/` opens the start page with four problem statements. The first one opens the story intro, the second opens the story of the fake helpdesk. Both lead to ShieldOS. "Back" returns to the start page. "Classic view" on any story screen goes back to the dashboard, and the "Detective office" tab goes the other way.

| Route | Screen |
|---|---|
| `#/start` | Employee Espionage: pick a problem statement. The stakeout picture is in `src/story/pixel/stakeout.js`. Edit the list in `src/views/story/Start.jsx` |
| `#/intro` | The lost bid, told as a memo |
| `#/helpdesk` | The phishing email, told as a memo |
| `#/office` | Walkable office: case board, replay screen, corkboard, interview door, computer, evidence locker |
| `#/replay/CASE-001` | Pixel replay of the case timeline |
| `#/interview/CASE-001/E007` | Question a person of interest |
| `#/board/CASE-001` | Corkboard and final call |
| `#/overview`, `#/cases`, `#/cases/CASE-001`, `#/alerts` | Classic view |

### Demo flow (under 3 minutes)

1. Intro: "Start investigation".
2. Office: walk to the case board, press E, take Case 001.
3. Replay: watch the 02:10 burst and the email to PaperPlex. Use 4x if time is short.
4. Evidence locker: "Verify chain".
5. Interview: ask where they were, then "Pin to board".
6. Corkboard: pin the key evidence, link it, choose Accuse, "File your call".
7. If there is time, open the account takeover case. The right call there is Clear, not Accuse.

With the API running, "Use demo" in the top bar switches to the three demo cases. Use it if the live server has a problem during a pitch.

### How it is built

- `src/story/steps.js` turns a timeline into replay steps. Similar events within 10 minutes become one step, so 312 downloads play as one burst. It reads numbers and names from the event descriptions, so check `tests/steps.test.js` if the API wording changes.
- `src/story/scenes/` holds the Phaser scenes, and `src/story/pixel/` draws all art in code with 12 colours.
- `src/story/StoryContext.jsx` keeps progress in session storage, separately for live and demo. Only the first call on a case adds to the score.
- `src/demo/` holds the scripted suspects and the scoring for demo mode.
- To add a scene: write it in `src/story/scenes/`, show it with `PhaserStage`, and register its view in `STORY_VIEWS` in `src/App.jsx`.

If interviews answer "not set up on this server", install the Python packages in `agents/requirements.txt`.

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
| `CaseFile` | Story narrative and case-type stamp |
| `CaseReplay` | Replay player: picture, clock, controls and step list |
| `Avatar` | Pixel portrait made from an employee ID |
| `CaseComments` | Sign-in and investigator notes |

## Add to it

- **New screen:** add a file in `src/views/`, register it in `VIEWS` in `src/App.jsx`, and add a tab in `Header.jsx`.
- **New log type:** add a label in `SOURCES` (`src/format.js`) and an icon in `SourceIcon.jsx`. Without these it still shows, with its raw name and a plain icon.
- **New detector type:** add a label in `DETECTORS` (`src/format.js`).

# Layer 2 — Backend load testing with k6 (design)

**Status:** design only. No scripts implemented yet. Do not run anything in this folder against QA without coordinating with the team — see "Environment coordination" below.

## Goal

Answer three questions the Playwright layer cannot:
1. **Capacity:** how many concurrent users does portalqa survive before error rate > 1% or p95 > 2× baseline?
2. **Backend latency:** p95/p99 of the .NET RPC endpoints that power upload, search, and approval.
3. **Degradation mode:** what fails first — DB, IIS worker pool, auth, specific endpoint — so we know where to look when prod hurts.

## Why k6 (vs Artillery, JMeter, Locust)

| Tool      | Fit                                                                                       |
| --------- | ----------------------------------------------------------------------------------------- |
| **k6**    | JS scripts (same language as this repo), good thresholds/scenarios primitives, Grafana integration. **Chosen.** |
| Artillery | JS too, but weaker reporting and smaller community for complex scenarios.                 |
| JMeter    | GUI-heavy, XML test plans, awkward to version-control.                                    |
| Locust    | Python — another stack to maintain.                                                       |

## RPC capture method

The backend is .NET RPC (not REST). `CLAUDE.md` warns: "Speculative REST calls fail with 404." So we can't hand-roll requests from OpenAPI — we have to record what the real client sends.

**Capture pipeline:**
1. Run a Playwright script for each target journey with `--trace on`:
   ```bash
   npx playwright test tests/docuquest/dq-full-lifecycle.spec.ts --trace on --project=docuquest
   ```
2. Open the trace in the Playwright Trace Viewer → Network tab.
3. For each RPC call the journey makes, capture: URL, method, headers (esp. `RequestVerificationToken`, `__RequestVerificationToken`, anti-forgery, `Content-Type`), and the body payload.
4. Translate into a k6 script, templating values that must change per-VU (user id, doc title, timestamps).

Alternative: `HAR` export from Chromium DevTools → feed to `har-to-k6`:
```bash
npx har-to-k6 recorded.har -o scripts/generated.js
```
Expect to hand-clean the output — the generated script will replay literally, so dynamic tokens need to be parsed from prior responses.

**Auth:** reuse `.auth/user.json` storage state. k6 can load cookies via an `http.cookieJar()`; extract from the Playwright-generated JSON and seed the jar in `setup()`.

## Scenario matrix

| Scenario | VUs | Duration | Purpose                                                              | Fail if                                              |
| -------- | --- | -------- | -------------------------------------------------------------------- | ---------------------------------------------------- |
| `smoke`  | 1   | 1 min    | Sanity check — script works end-to-end, no regressions in endpoint shape. | any error, p95 > baseline × 1.5                      |
| `load`   | 20  | 10 min   | Realistic peak (QA is small — 20 concurrent users is plausible prod). | error rate > 1%, p95 > 2 s on reads, > 5 s on writes |
| `stress` | ramp 10 → 100 | 15 min | Find the knee of the curve. Expect failures — we're looking for *when*. | (no auto-fail; manual analysis)                      |
| `soak`   | 15  | 30 min   | Memory leaks, connection-pool exhaustion, slow GC buildup.           | p95 drifts up > 30% from first third to last third   |

## Target journeys

Priority order — start with #1 and #2, add the rest as needed:

1. **Login + dashboard fetch** — `GET /isoquest/...dashboard`, plus the RPC calls the dashboard fires to populate the three tables. Baseline read load.
2. **Search** — dashboard search filter on 5 common terms. Tests indexing + read throughput.
3. **Document upload** — `POST` multipart + subsequent workflow state transitions. Tests write path + file handling.
4. **Approval transition** — admin-impersonation flow (approve → issue). Tests workflow state machine.
5. **Periodic review trigger** — background-ish path, often the slowest.

## Thresholds (k6 syntax)

```js
thresholds: {
  http_req_failed:          ['rate<0.01'],         // < 1% error
  http_req_duration:        ['p(95)<2000'],        // global p95
  'http_req_duration{kind:read}':  ['p(95)<1500'], // reads tighter
  'http_req_duration{kind:write}': ['p(95)<5000'], // writes looser
  checks:                   ['rate>0.99'],         // response-body assertions
}
```

Tag every request `{ kind: 'read' | 'write' }` so the global p95 doesn't hide slow writes behind fast reads.

## Environment coordination

**This is the part that bites if skipped.**

- QA (`portalqa.isoquestonline.com`) is shared with functional tests, manual QA, and demo sessions.
- A 100-VU run will **poison any concurrent Playwright functional run** and may trip rate-limiters or temp-ban the test account.
- Required before any non-smoke run:
  1. Announce in the team channel ≥ 24 h ahead.
  2. Confirm no demo scheduled in the window.
  3. Pause the nightly Playwright job if it runs during the window.
  4. Use a dedicated load-test user — not the shared `DQ_USERNAME`.
- **Smoke** (1 VU, 1 min) is safe to run ad-hoc.
- Bigger scenarios ideally belong on a **dedicated perf environment**. Ask infra whether one can be spun up — even a snapshot of QA would work. If not, the above coordination is mandatory.

## Suggested folder layout (when implementing)

```
perf/k6/
├── README.md              ← this file
├── config/
│   ├── thresholds.js      ← shared threshold objects per scenario
│   └── users.js           ← VU identity pool (seeded test accounts)
├── lib/
│   ├── auth.js            ← cookie-jar setup from .auth/user.json
│   ├── antiforgery.js     ← parse __RequestVerificationToken from HTML
│   └── journeys/
│       ├── dashboard.js
│       ├── search.js
│       └── upload.js
├── scenarios/
│   ├── smoke.js
│   ├── load.js
│   ├── stress.js
│   └── soak.js
└── results/               ← gitignored; k6 JSON + Grafana export
```

## Reporting

- **CLI:** k6 prints summary at end of run — good for smoke.
- **JSON output:** `k6 run --out json=results/run-$(date +%s).json` for post-hoc diffing.
- **Optional Grafana/InfluxDB:** `--out influxdb=...` if we want live dashboards. Decide once we see whether anyone actually watches runs live.

## Open questions — resolve before coding

1. Is there a non-shared perf env available, or must we timebox QA windows?
2. What is "prod peak concurrent users"? The 20 VUs above is a guess. Talk to ops for real numbers.
3. Will the .NET side object to anti-forgery-token reuse across VUs, or must each VU fetch its own token first?
4. Do we have a budget for a managed k6 Cloud account, or are we running locally only? (Local is fine for now.)

## Effort estimate

- RPC capture for journey #1 + #2: ~4 hours.
- Auth + anti-forgery plumbing: ~3 hours (this is the tricky bit — expect surprises).
- Scenarios + thresholds: ~2 hours.
- First real load run + tuning: ~4 hours.
- **Total: ~1.5 days** once env coordination is approved.

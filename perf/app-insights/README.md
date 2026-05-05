# Real performance monitoring for DocuQuest — Application Insights + SQL Query Store

**Scope:** this is a wiring plan. Apply the code in the main **DocuQuest .NET app** repo and the **AngularJS frontend** repo — *not* in this E2E test suite repo. This folder documents the design so the rollout is repeatable.

**Goal:** replace guesswork with real data from real users. After one week you will know exactly which endpoints, queries, and pages are slow, and for which tenants.

---

## Why this combo

| Layer | Tool | What it tells you |
|---|---|---|
| Backend | Application Insights .NET SDK | Every HTTP request, every SQL call, every exception, every dependency (Redis, storage, external APIs). End-to-end flame graphs per request. |
| Frontend | Application Insights JS SDK | Every page load from every real user. Core Web Vitals, custom timings (e.g. Angular-stable). Correlates to the backend trace via W3C traceparent. |
| Database | SQL Server Query Store | Historical query stats, slow queries, plan regressions. Catches DB issues even when APM aggregates hide them. |

AI stitches backend + frontend traces into **one view** per user action. That is the single biggest win over running three separate tools.

---

## Prerequisites

- An Azure subscription (IntellaQuest likely already has one since the portal is `portalqa.isoquestonline.com` and may be hosted in Azure — confirm with infra).
- Create an **Application Insights resource** per environment (prod, staging, qa). Use a **workspace-based** resource so data goes to a Log Analytics workspace (not classic) — classic is deprecated.
- Capture the **connection string** (not the old instrumentation key) for each environment. Format:
  ```
  InstrumentationKey=...;IngestionEndpoint=https://...;LiveEndpoint=...
  ```
- Store connection strings in the same secret store the app already uses (Azure Key Vault, environment variables, etc.). Never commit.

Estimated cost on a small portal like QA: **~$5-$15/month per environment** at default sampling.

---

## 1. Backend — .NET wiring

### 1.1 Install packages

In the main DocuQuest web project:

```
dotnet add package Microsoft.ApplicationInsights.AspNetCore
dotnet add package Microsoft.ApplicationInsights.SnapshotCollector    # optional but worth it
```

### 1.2 Register in `Program.cs` / `Startup.cs`

**.NET 6+ `Program.cs`:**
```csharp
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplicationInsightsTelemetry(options =>
{
    options.ConnectionString = builder.Configuration["ApplicationInsights:ConnectionString"];
    options.EnableAdaptiveSampling = true;          // protect your bill
    options.EnableHeartbeat = true;
    options.EnablePerformanceCounterCollectionModule = true;
    options.EnableDependencyTrackingTelemetryModule = true;   // captures SQL, HTTP out, etc.
});

// Enrich every telemetry item with tenant/site, so filtering in AI is easy.
builder.Services.AddSingleton<ITelemetryInitializer, TenantTelemetryInitializer>();
```

**Classic .NET Framework `Global.asax.cs`:** use `Microsoft.ApplicationInsights.Web` package + `ApplicationInsights.config`. Same shape.

### 1.3 `TenantTelemetryInitializer`

Every DocuQuest request is scoped to a tenant/site (e.g. `lawrence-qa`). Tag every telemetry item with it so dashboards slice cleanly.

```csharp
public sealed class TenantTelemetryInitializer : ITelemetryInitializer
{
    private readonly IHttpContextAccessor _httpContext;
    public TenantTelemetryInitializer(IHttpContextAccessor httpContext) => _httpContext = httpContext;

    public void Initialize(ITelemetry telemetry)
    {
        var ctx = _httpContext.HttpContext;
        if (ctx == null) return;

        // Extract tenant from URL segment: /docuquest/sites/{tenant}/...
        var parts = ctx.Request.Path.Value?.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (parts is { Length: >= 3 } && string.Equals(parts[1], "sites", StringComparison.OrdinalIgnoreCase))
        {
            telemetry.Context.GlobalProperties["tenant"] = parts[2];
            telemetry.Context.GlobalProperties["module"] = parts[0]; // docuquest, peoplequest, etc.
        }

        // User id, if authenticated — from the existing auth claim you already use.
        var userId = ctx.User?.FindFirst("sub")?.Value;
        if (!string.IsNullOrEmpty(userId))
        {
            telemetry.Context.User.Id = userId;
        }
    }
}
```

### 1.4 Correlate with the frontend

Application Insights auto-reads the W3C `traceparent` header. As long as the JS SDK sends it (it does by default — see §2), you get a single end-to-end trace with **one request ID that spans browser → server → SQL**. No extra code.

### 1.5 Custom events for the .NET RPC path

The app is .NET RPC, so the generic "controller X took Y ms" view is less useful than it would be for REST. Add a small wrapper that emits a named `customEvent` per RPC method:

```csharp
public sealed class RpcTelemetryFilter : IActionFilter
{
    private readonly TelemetryClient _client;

    public RpcTelemetryFilter(TelemetryClient client) => _client = client;

    public void OnActionExecuting(ActionExecutingContext context) { }

    public void OnActionExecuted(ActionExecutedContext context)
    {
        if (context.HttpContext.Items["RpcStartedUtc"] is not DateTime started) return;
        var elapsed = DateTime.UtcNow - started;

        _client.TrackEvent("RpcCall", new Dictionary<string, string>
        {
            ["rpcMethod"] = context.ActionDescriptor.DisplayName ?? "unknown",
            ["succeeded"] = (context.Exception == null).ToString(),
        }, new Dictionary<string, double>
        {
            ["durationMs"] = elapsed.TotalMilliseconds,
        });
    }
}
```

With that, you can query `customEvents | where name == "RpcCall"` and get a clean "which RPC methods are slowest" report.

---

## 2. Frontend — AngularJS wiring

### 2.1 Install the JS SDK

Preferred: add to the main layout template / master HTML so every page loads it before any app code. Use the **snippet**, not npm — that ensures telemetry captures errors during bundle load.

```html
<!-- Paste into the <head> of the master layout, above app bundle -->
<script type="text/javascript">
!function(T,l,y){/* …Microsoft's official AI snippet… */}(window,document,{
  src: "https://js.monitor.azure.com/scripts/b/ai.3.gbl.min.js",
  crossOrigin: "anonymous",
  cfg: {
    connectionString: "__AI_CONNECTION_STRING__",    // substituted server-side per env
    enableAutoRouteTracking: true,                   // AngularJS $locationChangeSuccess → pageview
    enableCorsCorrelation: true,                     // adds W3C traceparent to XHRs
    enableRequestHeaderTracking: true,
    enableResponseHeaderTracking: true,
    disableFetchTracking: false,
    loggingLevelConsole: 0,
    samplingPercentage: 100,                         // start at 100, reduce if cost balloons
  },
});
</script>
```

Replace `__AI_CONNECTION_STRING__` server-side per environment. Same value as the backend's AI resource.

### 2.2 Identify the user + tenant on the frontend too

Once auth completes (your OIDC callback), set the authenticated user context so frontend telemetry matches backend:

```javascript
// After OIDC login completes
if (window.appInsights && user) {
  window.appInsights.setAuthenticatedUserContext(
    user.id,          // must match backend sub claim
    user.tenantId,    // account id — used for "which tenant is slow"
    true              // storeInCookie — keep across pages
  );
}
```

### 2.3 Custom timing: Angular-stable

Core Web Vitals (LCP, INP, CLS) fire automatically. But the signal that matches perceived speed on *this* app is our "Angular stable" metric. Add it to every route:

```javascript
// In a single AngularJS run block
app.run(['$rootScope', '$browser', function($rootScope, $browser) {
  $rootScope.$on('$routeChangeStart', function() {
    $rootScope._navStart = performance.now();
  });

  $rootScope.$on('$routeChangeSuccess', function() {
    var started = $rootScope._navStart || performance.now();
    $browser.notifyWhenNoOutstandingRequests(function() {
      var ms = performance.now() - started;
      var route = (location.pathname || '').replace(/\/\d+/g, '/:id'); // normalize ids
      if (window.appInsights) {
        window.appInsights.trackMetric({
          name: 'angularStable',
          average: ms,
          properties: { route: route },
        });
      }
    });
  });
}]);
```

Now `customMetrics | where name == "angularStable"` gives you real user p50/p95 per route, segmented by tenant, broken down by day.

### 2.4 Track specific user actions

For each of the actions we budgeted in Layer 1 (search, tab switch, upload-modal-open), emit a `trackEvent` on click with duration:

```javascript
// Helper — wrap any action in this
function timedAction(name, fn, extraProps) {
  var start = performance.now();
  var done = function() {
    var ms = performance.now() - start;
    window.appInsights && window.appInsights.trackEvent(
      { name: 'UiAction' },
      Object.assign({ actionName: name }, extraProps || {}),
      { durationMs: ms }
    );
  };
  var result = fn();
  if (result && typeof result.then === 'function') {
    return result.then(function(v) { done(); return v; }, function(e) { done(); throw e; });
  }
  done();
  return result;
}

// Usage (example — wire into existing search handler)
$scope.search = function(query) {
  return timedAction('docuquest.search', function() {
    return DocumentsService.search(query);
  }, { tenant: currentSite });
};
```

---

## 3. Database — SQL Server Query Store

Almost free. Two SQL commands + a monthly review. Run in the DocuQuest app database:

```sql
ALTER DATABASE [DocuQuest] SET QUERY_STORE = ON;
ALTER DATABASE [DocuQuest] SET QUERY_STORE (
    OPERATION_MODE = READ_WRITE,
    CLEANUP_POLICY = (STALE_QUERY_THRESHOLD_DAYS = 30),
    DATA_FLUSH_INTERVAL_SECONDS = 900,
    INTERVAL_LENGTH_MINUTES = 15,
    MAX_STORAGE_SIZE_MB = 1024,
    QUERY_CAPTURE_MODE = AUTO,
    SIZE_BASED_CLEANUP_MODE = AUTO
);
```

After 24 hours of traffic, in SSMS under the database tree you get:
- **Top Resource Consuming Queries** — which queries eat the most CPU / IO / duration
- **Regressed Queries** — queries whose plan got slower
- **Tracked Queries** — pin a specific query and watch its trajectory

Common DocuQuest wins you will likely find:
- N+1 on dashboard (3 tables × row-by-row permission check)
- Missing index on `Documents.Title` for search
- Large plan cache churn from generated WHERE clauses

---

## 4. First-week playbook

Day 1–2: wire it up, deploy to QA first. Confirm data is arriving (AI "Live Metrics" should show requests in real time).

Day 3–7: collect baseline. Do nothing yet — you need a week of real traffic to see the pattern.

Day 7+: open the following AI queries.

### Starter KQL queries

Paste into Azure Portal → Application Insights resource → Logs.

**Which pages are slowest (real users, not you):**
```kql
pageViews
| where timestamp > ago(7d)
| summarize p50=percentile(duration, 50),
            p95=percentile(duration, 95),
            count=count()
          by name
| order by p95 desc
| take 20
```

**Which RPC calls are slowest:**
```kql
customEvents
| where name == "RpcCall" and timestamp > ago(7d)
| extend durationMs = todouble(customMeasurements["durationMs"])
| summarize p50=percentile(durationMs, 50),
            p95=percentile(durationMs, 95),
            count=count()
          by tostring(customDimensions["rpcMethod"])
| order by p95 desc
```

**Angular-stable per route per tenant (the real user experience):**
```kql
customMetrics
| where name == "angularStable" and timestamp > ago(7d)
| summarize p50=percentile(value, 50), p95=percentile(value, 95), n=count()
          by tostring(customDimensions["route"]), tostring(customDimensions["tenant"])
| order by p95 desc
| take 50
```

**Slowest SQL per request:**
```kql
dependencies
| where type == "SQL" and timestamp > ago(7d)
| summarize p95=percentile(duration, 95), count=count() by name
| order by p95 desc
| take 20
```

**Who is the unlucky p95 user (session-level):**
```kql
pageViews
| where timestamp > ago(24h)
| summarize worst=max(duration), route=any(name) by session_Id
| order by worst desc
| take 20
```

### Alerts (configure after baseline)

In Azure Monitor → Alert Rules:

| Signal | Condition | Severity |
|---|---|---|
| Server response p95 | > 2s for 10 min | Sev 2 |
| Failed requests | > 1% for 5 min | Sev 1 |
| `angularStable` p95 | > 5s for 15 min on any tenant | Sev 3 |
| Browser exceptions | > 20/min | Sev 2 |
| RPC `succeeded == "False"` rate | > 2% for 10 min | Sev 1 |

Start with email-only. Only wire to PagerDuty/Slack after a week of tuning — baseline alerts always fire spuriously at first.

---

## 5. How this fits with the Playwright perf suite

We now have three tiers of perf signal:

| Tier | Source | Question it answers |
|---|---|---|
| **Playwright `@perf` project** (this repo) | Synthetic, you-against-QA | "Did my change cause a regression in controlled conditions?" Runs pre-merge. |
| **Application Insights** | Real users, all the time | "How is DocuQuest actually performing right now, for whom?" Always on. |
| **k6 load tests** (Layer 2, designed) | Synthetic, concurrent | "Can DocuQuest survive N concurrent users?" Run before capacity events. |

They complement, they don't replace. RUM is the source of truth for "what users experience." Synthetic catches regressions *before* they hit users. Load tests find the ceiling.

---

## 6. Privacy & compliance notes

- AI strips common secrets (passwords) from request payloads by default, but **not custom properties**. If you add anything custom, do not include PII.
- URL path may contain document titles. For DocuQuest this is generally OK since titles aren't PII, but confirm with legal/compliance before enabling URL tracking on shared tenants.
- Set data retention to the minimum useful (30–90 days for logs, 13 months for metrics).
- If you ever go multi-region, host the AI resource in the same region as the app to avoid cross-region data-residency issues.

---

## Effort estimate (real)

| Task | Time |
|---|---|
| Provision AI resources (QA, staging, prod) | 1 h |
| Backend SDK + TenantTelemetryInitializer + RpcTelemetryFilter | 4 h |
| Frontend snippet + user context + `angularStable` timing + `timedAction` wiring | 4 h |
| Query Store enable | 30 min |
| Deploy QA, sanity-check data arrives | 1 h |
| Baseline KQL dashboards | 2 h |
| Configure alerts after one week | 1 h |
| **Total** | **~1.5 working days** |

---

## Open questions before implementation

1. Is the portal hosted in Azure? If not (AWS, on-prem, etc.), AI still works but you lose some native integrations. Consider Datadog APM as an alternative if the stack is AWS-native.
2. Which repo owns the shared master layout? The frontend snippet must be injected server-side per env, so it needs coordination with whatever serves the HTML shell.
3. Is there an existing Application Insights resource from the older .NET portal? Reuse it or start clean?
4. Budget approval needed? At ~$15/env/month it's a rounding error, but procurement may still need a PO.

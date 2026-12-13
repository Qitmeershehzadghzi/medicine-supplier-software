# PharmaDistro performance audit · 13 December 2026

Branch `performance-optimization` from `c3ec9f5`. No production writes, migrations or branch promotion. The results support a staging trial. They do not establish production latency.

## Findings

- The stock endpoint joined medicines and companies on every batch, hydrated Mongoose models, converted them to objects and searched in JavaScript. The browser also stringified entire rows and rendered every batch. MongoDB now filters by batch, medicine, formula, rack, supplier, date and status before enrichment. The register uses 50 rows and period counts. Returns fetch a bounded stock page after party selection. The non-interactive reorder list uses a virtual viewport above 100 rows.
- The old sales date index found the right rows but still fetched every invoice to sum prices and profits. The partial covering index excludes cancelled invoices and keeps active values available to the query. Purchases have a separate covering index. Closing reads directly from the authoritative records. Edits and cancellations update index membership with the write. Approved credits are still posted on claim date. No separate summary store, background worker or stale P&L cache was added.
- Cash reporting projected and merged all ledger and expense entries before a blocking facet sort. The new query aggregates totals separately, bounds each sorted input before merging and populates just 25 entries. The payment type filter distinguishes store receipts from supplier payments. Cent rounding and revision sign handling are preserved. Ledger summaries now show matching debits and credits separately from the current balance.
- Automatic four-line invoices used one batch read per line and one write per allocation. The new path loads ordered sellable batches once, reserves shared quantities across repeated lines and applies conditional bulk deductions in the same transaction. Unmatched stock aborts the transaction. Manual and mixed overrides retain the existing validation path. Credit settlement projects outstanding values and batches guarded writes. No parallel operations are performed within a transaction.
- The main dashboard now counts expiry and inventory together. The older dashboard path runs independent reads concurrently with bounded Pakistan dates. Production disables automatic index creation, so missing indexes on a deployment are possible. Production index inventory, region and Atlas tier were not accessible. Vercel uses the existing shared connection promise with bounded pools, zero minimum connections and idle expiry. Redis startup is skipped when unconfigured.
- Five-minute cached customer/company balances and two-minute medicine stock could be stale across writes or serverless processes. Those responses are now read fresh. The small search latency increase is intentional. Only overlapping identical master reads for the same session share transport. Writes invalidate pending reuse. Old searches cancel, the register debounces for 250 ms and billing cancels superseded store lookups. The fallback in-memory cache is bounded. No demonstrated heap leak was established.
- Date presets cover today, Monday to today, month to date, year to date and custom dates. Inclusive Pakistan calendar days use a half-open UTC interval. Filters cover sales, store, purchase, supplier, both ledgers, cash, expenses, profit, returns, movement, batches and expiry. Default expiry alerts include expired batches and 90 days ahead. Explicit ranges allow later expiry. Medicine movement supports brand/formula filtering, retaining its top-ten and zero-sales presentation. Prefix an invoice number with `=` in Sales for an exact indexed lookup.
- Register exports read 1,000 records per keyset chunk, check session continuity and respect rate limits. Supported browsers stream to disk. Other browsers accumulate CSV blobs. Movement cash exports contain raw ledger values and a separate expense section in the same file. Dates in raw exports are UTC timestamps. This is a live read across requests, not an immutable closing snapshot. Freeze posting during a formal export if the business needs a reconciled point in time.

## Measurement design

Node 24.24.0, MongoDB 7.0.24 single local WiredTiger replica member, Linux shared Xeon Platinum 8573C host reporting about 9.7 GiB RAM. Mongoose monitoring enabled. No remote database or Redis in the harness. Authenticated in-process Express requests exercise middleware, controllers, BSON, serialization and test response parsing. They exclude TLS, Vercel, the global HTTP middleware and real WAN delay. Command durations include driver round trips and overlap when concurrent. Their sum may exceed elapsed API time. The isolated harness connects directly, so it does not test production pool saturation.

The query spans 1 Dec 2026 through 1 Dec 2030 inclusive. Each 100 generated transaction documents contain 35 four-line sales, 5 purchases, 1 return and 59 ledger entries including payments. The largest stage has 350,000 seeded sales, 50,000 purchases, 10,000 returns and 590,000 ledger entries. Another 20 suppliers, 500 stores, 2,000 medicines and 10,000 batches are separate. Real invoice-save probes add a small number of extra records. Raw bulk fixtures model query load with repeated amounts and a regular distribution. They are not a balanced accounting simulation. The transactional workflow tests use the application itself.

The baseline preceded implementation. Each stage used one initial request and five warm repetitions, with 20 warm samples at the largest optimized stage. Nearest-rank p95 equals the maximum for five samples. The optimized cold run restarts mongod after loading each stage. Only the first profit query is the first report after restart. OS file caches remain and the baseline did not restart the server. Four concurrent requests use the same owner token. This measures contention, not a sustained independent-user load test. Sampled RSS is the Node process at endpoint completion, not peak heap or database RAM. Use the JSONL files for all measurements. The arrays are p50, p95 and maximum milliseconds. The benchmark was run during implementation. Later export, migration and UI changes were regression tested separately.

## Four-year P&L across stages

|Transactions|Baseline p50|After restart|Warm p50 / p95 / max|Four concurrent p50 / p95 / max|
|---:|---:|---:|---:|---:|
|10,000|13.46|54.94|8.13 / 9.63 / 9.63|13.94 / 23.38 / 23.38|
|100,000|122.19|128.82|36.01 / 39.72 / 39.72|77.44 / 84.7 / 84.7|
|500,000|530.36|222.73|184.37 / 244.55 / 244.55|333.59 / 412.38 / 412.38|
|1,000,000|1103.85|397.48|334.19 / 409.38 / 413.34|740.52 / 784.26 / 784.26|

## Largest stage in milliseconds

|Workload|Before p50 / p95 / max|After p50 / p95 / max|After first|DB command sum p50|
|---|---:|---:|---:|---:|
|profit|1103.85 / 1131.09 / 1131.09|334.19 / 409.38 / 413.34|397.48|367|
|register|1114.08 / 1134.52 / 1134.52|320.22 / 387.83 / 406.22|332.48|357|
|detail|4.77 / 5.12 / 5.12|5.48 / 7.38 / 7.8|6.39|3|
|store|5.59 / 6.83 / 6.83|5.78 / 7.02 / 9.08|239.25|7|
|purchase|116.83 / 149.54 / 149.54|47.99 / 68.72 / 124.6|105.93|65|
|ledger|4.53 / 5.2 / 5.2|6.99 / 8.08 / 12.84|214.75|6|
|dashboard|23.18 / 27.52 / 27.52|19.71 / 26.88 / 27.11|31.7|25|
|medicine|1.62 / 1.9 / 1.9|7.15 / 8.43 / 8.51|13.48|5|
|customer|1.35 / 1.84 / 1.84|3.24 / 4.81 / 7.39|3.77|2|
|stock|532.59 / 734.63 / 734.63|20.19 / 36.25 / 95.32|47.42|17|
|cash|3649.55 / 4141.93 / 4141.93|914.93 / 1169.93 / 1308.84|975.76|915|
|invoice|20.57 / 22.83 / 22.83|14.13 / 19.52 / 20.66|35.08|8|
|batchPage|—|22.82 / 30.22 / 30.46|32.72|23|
|movement|—|9.57 / 12.76 / 12.82|39.36|10|
|receipts|—|262.61 / 309.2 / 322.91|298.28|261|

Highest sampled Node RSS across all stages was 648 MiB before and 264 MiB after. Garbage collection and timing affect these samples.

The register includes totals across all pages. Detail omits totals. Store is a single customer. Ledger before measured a page only, after includes period sums. Stock compares the same search API without pagination, while batchPage tests the new screen query. The movement probe searches a single brand. Search medians include the old cache hits. Four-line saves went from 17 to 11 database commands. The first 51-row sales cursor retained the existing invoiceDate/_id index.

MongoDB executionStats on the largest sales grouping showed 350,024 documents and keys examined in 1,204 ms before. After it read 350,039 keys and **zero** invoice documents in 352 ms using perf_active_sales. Different probe counts account for the 15 extra keys. The FEFO probe moved from medicine_1 to perf_fefo and examined five batches in both runs. This demonstrates index choice, with no measured reduction in that tiny result set. Explain timings are separate executions.

## Browser, network and test results

- Headless Chromium with production Vite assets and mocked loopback responses. Response end to two animation frames after DOM availability includes parsing, rendering, Playwright scheduling and frame alignment. Median of the last three samples for stock fell from 2,812 to 83 ms, with 10,000 rows reduced to 50. Invoice rows stayed at 50 and went from 94 to 90 ms. The last three invoice navigation totals had medians of 230 and 248 ms. No overall navigation speedup is established for that screen. See browser.txt, first eight lines before, next eight after.
- The AdminDashboard chunk fell from 67.35 to 50.88 kB uncompressed through splitting lower-frequency tools. The entry chunk increased from 236.04 to 236.85 kB. Billing still fetches a full catalogue and store directory. Large directories and unfiltered medicine movement remain potential bottlenecks.
- Four independent HTTPS health checks from the hosted runner all returned 200. Total times ranged from 5.87 to 10.96 s, with 5.54 to 5.94 s elapsed through TLS setup. The runner uses mediated network access, so the timing cannot identify Karachi latency or prove an Atlas or Vercel cold start. No authenticated production traces were collected. Staging can enable PERF_TIMING=1 to expose connection readiness and handler time in Server-Timing. Compare with browser DNS, connection, TTFB, transfer and rendering timings. This header is opt-in and was not evaluated on Vercel.
- 94 backend tests passed, zero skipped on an isolated replica set. 11 frontend tests passed and the production build succeeded. Tests cover role boundaries, import protections, transaction requirements, invoice edits and cancellations, ledger settlement, FEFO, concurrent oversell, shared reads, PKT midnight, expenses, returns, cash filters, export ties and targeted migration rollback. Browser checks used mocked data for keyboard row navigation, export download, reorder virtualization, hover and mobile navigation. No production customer session was used.
- Performance targets were met for the listed local medians, including the four-year P&L. Cash p95 of 1,169.93 ms exceeded one second. No end-to-end production target is established. The monthly cash endpoint still computes totals on each page. Consider daily rollups only after staging profiling, with transactional updates for backdated mutations, cancellation, credit notes and reversals, a rebuild path and reconciliation against raw data.
- The codebase uses one workspace per database. There is no shared businessId discriminator to index. Keep separate databases, app credentials and cache namespaces for independent businesses. Never put multiple businesses in the same database on this branch. Authentication and role checks remain in place. Stock guards and transactions protect concurrent writes. The tests do not prove general idempotency for repeated identical client submissions. Avoid automatic POST retries. Add durable request identifiers before introducing offline retries.
- Browser-facing registers are bounded. Legacy unpaged API modes, dispatch, warehouse, global substring search, unfiltered movement, aging and very deep numbered pages deserve separate scale tests. No exhaustive timing of every endpoint, memory soak, failover or production stress test was performed. Page and total reads can race with another transaction. Export during quiet periods. Large browser fallback downloads can still use significant memory. The application does not implement a multi-request snapshot or a financial period lock.

## Reproduction

Use a clean local checkout, Bash, Node 24 and no production environment file. The benchmark starts its own disposable local replica set and does not consume MONGO_URI. The test runner overrides both database environment variables for child tests. Run on an isolated development host. MongoDB Memory Server downloads MongoDB 7.0.24 unless MONGOMS_SYSTEM_BINARY points to a matching local executable.

```bash
git switch performance-optimization
cd backend
npm ci
npm install --no-save --package-lock=false mongodb-memory-server-core@10.4.3
node performance.mjs --tests
node performance.mjs --cold --extended > optimized.jsonl
cd ../frontend
npm ci
npm test
VITE_API_BASE_URL=/api npm run build
python -m pip install playwright
python -m playwright install chromium
npm run preview -- --host 127.0.0.1 --port 5412 --strictPort &
preview=$!
sleep 2
python performance.py
kill "$preview"
cd ..
```

The optional CHROMIUM variable overrides the Playwright binary. For the original baseline, run from the optimized checkout root. The baseline frontend harness needs only the initial timing loop.

```bash
git worktree add --detach ../pharma-baseline c3ec9f5
cp backend/performance.mjs ../pharma-baseline/backend/
sed '/^    t.add_init_script("window.showSaveFilePicker/,$d' frontend/performance.py > ../pharma-baseline/frontend/performance.py
cd ../pharma-baseline/backend
npm ci
npm install --no-save --package-lock=false mongodb-memory-server-core@10.4.3
node performance.mjs > baseline.jsonl
cd ../frontend
npm ci
VITE_API_BASE_URL=/api npm run build
npm run preview -- --host 127.0.0.1 --port 5412 --strictPort &
preview=$!
sleep 2
python performance.py
kill "$preview"
```

## Index plan and rollout

The source of truth is [performanceIndexes.js](../../backend/src/utils/performanceIndexes.js). The migration checks the existing non-unique compound register indexes since production autoIndex is disabled. It preserves existing indexes and skips matching key and partial specifications. It never calls syncIndexes or deletes data. Check the unique invoice, purchase, claim and medicine/batch indexes separately before launch. The script intentionally does not repair missing unique constraints.

|New index|Keys or purpose|
|---|---|
|perf_active_sales|invoiceDate, netAmount, totalProfit for cancelledAt null or absent|
|perf_medicine_period|items.medicine, invoiceDate, multikey|
|perf_purchase_value|billDate, netAmount|
|perf_claim_page|claimDate and _id descending|
|perf_expense_page|date and _id descending|
|perf_batch_page|expiryDate and _id ascending|
|perf_fefo|medicine, expiryDate for undamaged positive stock|
|perf_cash_page|date and _id descending|
|perf_cash_flow|date, transactionType, credit, debit, invoicePaidChange|

1. Rehearse against a staging replica set. Verify backups and restore, index storage headroom, connections, replication lag and disk I/O. Multikey and covering indexes cost writes and space. Review existing names, collations and redundant prefix indexes. Do not blindly drop them. For small Atlas tiers, verify the available storage first.
2. In backend, load MONGO_URI from the appropriate secret manager with an explicit database name. Record plan output. Set CONFIRM_DB to that exact database name before applying. Run once per database at low load. The migration builds sequentially and stops on error. Recheck after interruption.
3. Deploy the backend branch to a staging Vercel project linked only to staging data. Set the existing auth, origins, database and transaction configuration. Start with MONGO_POOL_SIZE=10 per instance and cap aggregate connections for actual concurrency. Deploy frontend with VITE_API_BASE_URL pointing to the matching API including /api. Keep both services near the database. Validate user roles, totals against source bills and ledger, FEFO saves and exports. Compare real Karachi cold and reused-connection timings. Promote backend before frontend after acceptance. Do not run performance.mjs on the production host.
4. Roll back frontend first, then backend to the previous deployment. Additional indexes may remain safely. Drop only indexes recorded as newly created by this release and confirmed unused. The rollback command accepts explicit perf names and preserves baseline indexes. Do not drop prerequisites or unique indexes.

```bash
cd backend
node migratePerformance.mjs plan
export CONFIRM_DB='replace_with_exact_database_name'
node migratePerformance.mjs apply
node migratePerformance.mjs plan
# Example of targeted rollback only if created by this rollout
node migratePerformance.mjs rollback perf_claim_page
```

## Files changed

- `backend/migratePerformance.mjs`
- `backend/performance.mjs`
- `backend/src/config/db.js`
- `backend/src/controllers/companyController.js`
- `backend/src/controllers/customerController.js`
- `backend/src/controllers/expenseController.js`
- `backend/src/controllers/inventoryController.js`
- `backend/src/controllers/ledgerController.js`
- `backend/src/controllers/medicineController.js`
- `backend/src/controllers/monthlyActivityController.js`
- `backend/src/controllers/purchaseController.js`
- `backend/src/controllers/reportController.js`
- `backend/src/controllers/returnController.js`
- `backend/src/controllers/salesController.js`
- `backend/src/models/BatchStock.js`
- `backend/src/models/Expense.js`
- `backend/src/models/LedgerEntry.js`
- `backend/src/models/PurchaseBill.js`
- `backend/src/models/ReturnClaim.js`
- `backend/src/models/SalesBill.js`
- `backend/src/routes/dashboardRoutes.js`
- `backend/src/server.js`
- `backend/src/services/cacheService.js`
- `backend/src/services/fefoEngine.js`
- `backend/src/services/ledgerService.js`
- `backend/src/utils/performanceIndexes.js`
- `backend/src/utils/reportRange.js`
- `backend/test/helpers/api.js`
- `backend/test/integration/performance.test.js`
- `frontend/performance.py`
- `frontend/src/api/client.js`
- `frontend/src/api/shareReads.js`
- `frontend/src/components/ExpiryAlerts.jsx`
- `frontend/src/components/ExportCsv.jsx`
- `frontend/src/components/MonthlyActivity.jsx`
- `frontend/src/components/Operations.jsx`
- `frontend/src/components/Period.jsx`
- `frontend/src/components/Returns.jsx`
- `frontend/src/pages/AdminDashboard.jsx`
- `frontend/src/pages/FastBillingTerminal.jsx`
- `frontend/test/shareReads.test.js`

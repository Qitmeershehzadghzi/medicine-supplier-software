# PharmaDistro — medicine wholesale distribution

PharmaDistro uses one configured workspace sign-in and one dashboard for companies, medicines, medical stores, purchases, sales, stock, dispatch, delivery, returns, payments and reports.

## Start locally

Requires Node.js **20.19 or newer** and MongoDB configured as a **replica set**, or a MongoDB Atlas connection. Billing, returns, collections and payments intentionally refuse to run on a standalone MongoDB server: all stock, bill and ledger changes must commit together.

1. Install dependencies with `npm install --prefix backend` and `npm install --prefix frontend`.
2. Copy `backend/.env.example` to `backend/.env`.
3. Set `MONGO_URI`, a random `JWT_SECRET` of at least 32 characters, and your own `OWNER_EMAIL`, `OWNER_USERNAME`, `OWNER_PASSWORD` (12+ characters). Never use shared demo credentials with real data.
4. Configure frontend/.env from frontend/.env.example for a custom API URL.
5. Run `npm run dev --prefix backend` and `npm run dev --prefix frontend` in separate terminals. Open http://localhost:5174 and sign in with the configured workspace account.

For a local MongoDB replica set, launch MongoDB with `--replSet rs0`, initialize it with `rs.initiate()` in mongosh, and use the sample connection string. Use the existing workspace account email and username when upgrading. On the first sign-in, a missing account is created using the configured password. An existing account keeps its password. Historical accounts and business records are retained.

## Business workflow

1. Open **Parties & Masters** to create companies and medical stores. Use **Medicines** to add the brand, generic name, strength (for example, 500 mg) and price per box. Cartons convert to the medicine's configured box count. Archive a medicine to remove it from billing while keeping stock and invoice history.
2. **Purchases:** select a company, add medicine lines, batch numbers and actual expiry dates, quantities, free scheme boxes, rates and discounts. Saving posts the supplier payable and receives stock. Expired purchases and medicines belonging to another company are rejected.
3. **Stock & Reorder:** search batches and review reorder levels. **Expiry Alerts** shows exact dates and available quantities for expired, 30-day and 31–90-day batches. Inventory CSV exports support reconciliation. Zero-stock medicines are included in reorder alerts.
4. **Sales & Invoices:** open New invoice from a medical store or choose the store in Sales & Invoices, then add whole-box lines, bonus boxes, prices and discounts. Valid batches are allocated in earliest-expiry order. Expired or quarantined stock cannot be sold. View an existing invoice to print or save it as PDF.
5. **Payments:** use **Receive payment** for stores or **Accounts & Reports → Pay Supplier** for companies. Customer receipts settle oldest outstanding invoices. **Party Statements** show references, debits, credits and running balances and can be exported as CSV.
6. **Returns & Claims:** process customer credit notes or supplier debit notes. Customer returns cannot exceed the stock/net value previously sold for the customer and batch. Damaged/expired customer returns stay on the return claim, outside sellable inventory; they do not quarantine sound stock sharing the batch number. Returned stock requires a real expiry date. The return screen includes batches with zero remaining stock for customer returns.
7. **Dispatch & Delivery:** create a gate pass under Stock Adjustments & Dispatch. Use Delivery & Collections to update delivery status and record cash.
8. **Month end:** open **Accounts & Reports → Monthly Money Report** and choose a month. The report uses Pakistan time and the ledger posting date. It shows payments at billing, later store receipts, supplier payments and operating expenses. Credit sales, unpaid purchases, returns and balance adjustments appear separately in the entries. Reconcile cheque clearance and any refunds with bank records. Use **Profit Reports** for accrual profit and loss.

Purchase trade and cash discounts apply sequentially. Purchase stock cost includes discounts and spreads the actual purchase value across paid plus bonus boxes. Repeated inward receipts use weighted average batch cost. Sales profit subtracts the cost of all supplied boxes, including free boxes. Existing historical stock costs and invoices are not rewritten.

## Verification

`npm run test:unit --prefix backend` runs billing validation, unit conversion, stock reservation and FEFO safeguard tests without MongoDB.

`npm test --prefix backend` additionally runs database integration suites. When TEST_MONGO_URI is set, the suites fail if a writable replica set cannot be reached. Without it, they may skip if the default local database is unavailable. Test databases use generated names and are removed by the tests. Use an isolated test server.

Build the dashboard with `npm run build --prefix frontend`.

The workspace opens at `/home` after sign-in. Open `/billing` to choose a store,
add medicines by box, review the payment and save. Saving opens the invoice
preview. **Print** supports A4 and 80 mm paper. **Send PDF** shares the A4 PDF
through the device sharing menu when file sharing is supported. Other browsers
download the PDF so it can be attached manually. Set up the business name,
address, phone and drug license in Business Settings before printing or sharing.

Open **Receive stock** at `/stock/receive` to choose a supplier and enter each
medicine's batch, expiry, received boxes and cost. Save the delivery to update
stock and the supplier ledger. **Company Stock** at `/stock` lists medicines by
company, including medicines with zero boxes. It shows physical and sellable
boxes separately. Use **Add stock** on a medicine to preselect it for the new
delivery. The owner can also select **Update default prices** to record the new
cost, selling price or retail price in the same transaction. Previous customer
invoices are at `/invoices`.
A static frontend host must serve `index.html` for workspace URLs on refresh.

For deployment, use the checklist in [SECURITY.md](SECURITY.md). Set `FRONTEND_ORIGINS` to the exact frontend origin in production. If the app and API share a domain, configure the web server to route `/api` to Express. Otherwise, set `VITE_API_BASE_URL` to the backend HTTPS API base before building the frontend. Monitor `GET /health` for application and database status.

## Operational notes

- Customer credit-limit overruns currently produce a warning rather than blocking invoices.
- Profit & Loss combines invoice profit, new return-note profit adjustments, recorded damage losses and operating expenses. Historical return notes and damage adjustments created before these fields existed need reconciliation; they are not rewritten.
- Company payments update the company ledger; purchase bill `paidAmount` records payment at receipt, not later allocations.
- Use MongoDB backups (for example, scheduled `mongodump` or Atlas backups) for recovery. CSV exports are reports, not full database backups. Test restore procedures before entering real stock.
- The app starts without sample business records. A database previously filled with demo records still contains them. Use a fresh MongoDB database for a clean start. The database-cleaning script deletes records and is not part of setup.
- Live database workflow verification and actual printer verification must be completed against the deployment environment before production use.

The medicine/batch pair now has a unique database index. If upgrading a database with duplicate batch records, reconcile those duplicates before enabling that index.

## Importing initial records

Open **Import Data** and download a template for the selected type. Import
companies before medicines and medicines before stock. Keep phone numbers as
text in Excel. Upload a UTF-8 CSV or an XLSX file with the template headers on its first worksheet. Replace formulas with values before importing. Expiry accepts YYYY-MM-DD, DD-MM-YYYY, MM-YYYY (the last day of the month), and Excel serial dates. XLSX workbooks using the 1904 date system are converted automatically.
The preview is read-only. Confirmation revalidates the file and saves a maximum
of 300 rows together. Opening stock creates batch balances without a supplier
bill. Enter opening receivables and payables separately so they are not counted
twice. Opening party balances are recorded in the respective ledgers.

## Scheduled backups and restore

On a persistent backend host, install MongoDB Database Tools and set
`BACKUP_DIRECTORY` to a private absolute path on a persistent disk. Keep it
outside the application and web roots. Setting BACKUP_DIRECTORY enables a daily run at 02:00 in the server time zone by default. Set BACKUP_TIME to change it or BACKUP_DAILY=false to disable scheduling. It checks every five minutes
and catches up after startup. Enable it on one host per backup directory.
The dashboard shows the latest complete archive, file size and recent run history. Set BACKUP_OFFSITE_DIRECTORY to copy each archive to a separate disk or mounted share. To run the same job from an external scheduler, set
`BACKUP_DAILY=false` and run `npm run backup --prefix backend` daily from the
repository root. Completed jobs remove this app's archives older than 30 days.
Use restricted host permissions, encrypted storage and a separate off-host copy.

This job dumps the app database only. For a consistent stock and ledger
snapshot, schedule the dump during a write-free window. For a production
installation that writes continuously, use provider snapshots or a dedicated
replica-set backup and follow MongoDB's oplog backup procedure.
[MongoDB backup guidance](https://www.mongodb.com/docs/database-tools/mongodump/mongodump-examples/)

Restore into a fresh database on an isolated replica set first. Put the
destination connection string in a private MongoDB tools config file under
the `uri` key and use the source database name from the backup configuration:

```sh
mongorestore --config=restore.yml --gzip --archive=pharmadistro-BACKUP.archive.gz --nsInclude='medicine_supplier.*' --nsFrom='medicine_supplier.*' --nsTo='pharmadistro_restore_check.*' --stopOnError
```

Point a test instance at `pharmadistro_restore_check` and reconcile counts,
stock boxes, invoices, outstanding balances and ledgers before switching any
production connection. Keep the existing production database until recovery
is verified. If an interrupted job leaves a lock file, remove it and the
temporary configuration only after confirming the backup process has exited.
[MongoDB restore examples](https://www.mongodb.com/docs/database-tools/mongorestore/mongorestore-examples/)

## Invoice printing

Enter the real business name, address, phone and license in **Business
Settings**. Upload a PNG, JPEG or WebP logo, or use the PharmaDistro mark.
Both Fast Billing and Sales & Invoices open the same print preview. Choose A4
or 80 mm thermal, then choose the matching paper size in the printer dialog.
The physical printer controls thermal roll size and cutting.

## Staff access and invoice cancellation

The workspace account configured in the environment is the Owner. **Staff
Accounts** provisions Operators and Salesmen. Disabling an account or
resetting its password revokes existing sessions. Operators can use billing,
purchases and payments. Salesmen can read invoices and collections recorded by
their own account. Mobile order booking is separate.

Owners can open an invoice under **Sales & Invoices → Open invoice → Edit invoice** and correct the rate, discount, boxes, bonus boxes, medicine lines, or notes. A reason is required. Correcting a cash total requires the amount actually collected or refunded. Saved corrections preserve the invoice number, update stock and the ledger together, and label the revised PDF. A dispatched invoice, an invoice with a later collection, or one with a matching return requires reconciliation before editing.

To cancel an invoice, open it under **Sales & Invoices** and enter a reason.
Eligible invoices stay in history and are marked cancelled. Stock, ledger and
audit changes commit in the same transaction. Invoices with dispatches,
subsequent collections or matching returns are held for reconciliation. A
cash or bank refund must be handled separately. **Audit Log** shows who changed
a record, when, and the recorded before and after values.

### Phase 1 smoke test

Use an isolated replica-set database and a private backup directory.

1. Preview each import type with an invalid row. Confirm should be unavailable
   and the target collection unchanged. Fix the file, confirm it, then compare
   stock quantities, party balances and their ledger entries.
2. Add an Operator and a Salesman, verify their menus and attempt an owner-only
   request with each staff session. Reset or disable a staff account and verify
   the old session is rejected.
3. Create an uncollected credit invoice with bonus boxes. Cancel it with a
   reason, then confirm the exact batch is replenished, the ledger nets to its
   previous balance, the invoice survives, and the audit event records the
   change. A second cancellation must fail.
4. Save the business profile and print the same invoice in A4 and 80 mm.
   Confirm medicine names, batch counts, amounts and the business details.
5. Use Backup now, check the dashboard timestamp, and restore the archive into
   an isolated database using the restore instructions above.

### Local replica-set verification on Windows

From the repository root in PowerShell, with the Docker engine running:

```powershell
docker compose -p pharmadistro-phase1 -f compose.phase1-test.yml up -d --wait --wait-timeout 100
$env:TEST_MONGO_URI = 'mongodb://localhost:27019/pharmadistro_tests?replicaSet=pharma-test'
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
npm run backup:test-restore --prefix backend
```

The restore drill requires mongodump and mongorestore on PATH or configured
with MONGODUMP_BINARY and MONGORESTORE_BINARY. It uses two freshly generated
databases on the local test replica set, compares all collection counts
including an empty collection, and removes its fixture databases after the run.
For parallel import verification, run the import integration test with the
same file and separate confirmations. When finished, shut down the container
with `docker compose -p pharmadistro-phase1 -f compose.phase1-test.yml down`.

### Owner login and password reset

The backend looks for `backend/.env` even when started from another directory.
Copy `backend/.env.example` if needed and set the owner email, username and
password along with `MONGO_URI` and `JWT_SECRET`. Sign in using the owner
email or username. The password is read exactly as configured. For local
development the frontend proxies `/api` to port 5000. If the backend runs on
another port, set `VITE_API_BASE_URL` to its base URL including `/api`.

For an existing owner with an earlier password, edit `OWNER_PASSWORD` in
`backend/.env`, then run:

```powershell
npm run reset-owner --prefix backend
```

The command checks both configured identifiers, creates a missing owner or
hashes the new password, enables the existing owner, and invalidates older
owner sessions. If the configured identifiers conflict with another account,
it stops. Server startup keeps the saved password.

### Opening-stock conflicts and import limits

Preview highlights any existing medicine and batch combination, regardless of
file formatting. To increase an existing batch, explicitly select **Add to
existing** on its row. A quarantined batch or mismatched expiry must be
corrected separately. The import is atomic and confirmation stays disabled
until all rows are valid or their eligible conflicts are approved.

CSV and XLSX uploads are limited to 1 MB and 300 nonblank data rows per file.
XLSX parsing uses local browser code in `workbookZip.js` and
`workbookToCsv.js`, with native decompression and XML parsing.

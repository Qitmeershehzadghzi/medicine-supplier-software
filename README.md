# PharmaDistro — medicine wholesale distribution

PharmaDistro uses one configured workspace sign-in and one dashboard for companies, medicines, medical stores, purchases, sales, stock, dispatch, delivery, returns, payments and reports.

## Start locally

Requires Node.js 20+ and MongoDB configured as a **replica set**, or a MongoDB Atlas connection. Billing, returns, collections and payments intentionally refuse to run on a standalone MongoDB server: all stock, bill and ledger changes must commit together.

1. Install dependencies with `npm install --prefix backend` and `npm install --prefix frontend`.
2. Copy `backend/.env.example` to `backend/.env`.
3. Set `MONGO_URI`, a random `JWT_SECRET` of at least 32 characters, and your own `OWNER_EMAIL`, `OWNER_USERNAME`, `OWNER_PASSWORD` (12+ characters). Never use shared demo credentials with real data.
4. Configure frontend/.env from frontend/.env.example for a custom API URL.
5. Run `npm run dev --prefix backend` and `npm run dev --prefix frontend` in separate terminals. Open http://localhost:5174 and sign in with the configured workspace account.

For a local MongoDB replica set, launch MongoDB with `--replSet rs0`, initialize it with `rs.initiate()` in mongosh, and use the sample connection string. Use the existing workspace account email and username when upgrading. On the first sign-in, a missing account is created using the configured password. An existing account keeps its password. Historical accounts and business records are retained.

## Business workflow

1. Create companies, medicines and medical stores in the dashboard. Medicine pricing is per whole box; cartons convert to the medicine's configured box count.
2. **Purchases:** select a company, add medicine lines, batch numbers and actual expiry dates, quantities, free scheme boxes, rates and discounts. Saving posts the supplier payable and receives stock. Expired purchases and medicines belonging to another company are rejected.
3. **Stock & Reorder:** search batches and review reorder levels. **Expiry Alerts** shows exact dates and available quantities for expired, 30-day and 31–90-day batches. Inventory CSV exports support reconciliation. Zero-stock medicines are included in reorder alerts.
4. **Sales & Invoices:** open New invoice from a medical store or choose the store in Sales & Invoices, then add whole-box lines, bonus boxes, prices and discounts. Valid batches are allocated in earliest-expiry order. Expired or quarantined stock cannot be sold. View an existing invoice to print or save it as PDF.
5. **Payments:** use Receive payment on a medical-store row. Customer receipts settle oldest outstanding invoices. **Party Statements** show references, debits, credits and running balances and can be exported as CSV.
6. **Returns & Claims:** process customer credit notes or supplier debit notes. Customer returns cannot exceed the stock/net value previously sold for the customer and batch. Damaged/expired customer returns stay on the return claim, outside sellable inventory; they do not quarantine sound stock sharing the batch number. Returned stock requires a real expiry date. The return screen includes batches with zero remaining stock for customer returns.
7. **Dispatch & Delivery:** create a gate pass under Stock Adjustments & Dispatch. Use Delivery & Collections to update delivery status and record cash.

Purchase trade and cash discounts apply sequentially. Purchase stock cost includes discounts and spreads the actual purchase value across paid plus bonus boxes. Repeated inward receipts use weighted average batch cost. Sales profit subtracts the cost of all supplied boxes, including free boxes. Existing historical stock costs and invoices are not rewritten.

## Verification

`npm run test:unit --prefix backend` runs billing validation, unit conversion, stock reservation and FEFO safeguard tests without MongoDB.

`npm test --prefix backend` additionally runs database integration suites. These suites **skip when MongoDB is unavailable**; a successful command alone is not proof that database integration ran. Configure `TEST_MONGO_URI` to an isolated test server and review the output. Integration helpers create fresh UUID-named test databases and only delete those generated databases afterward. Use an isolated test server rather than a live business server.

Build the dashboard with `npm run build --prefix frontend`.

## Operational notes

- Customer credit-limit overruns currently produce a warning rather than blocking invoices.
- Profit & Loss combines invoice profit, new return-note profit adjustments, recorded damage losses and operating expenses. Historical return notes and damage adjustments created before these fields existed need reconciliation; they are not rewritten.
- Company payments update the company ledger; purchase bill `paidAmount` records payment at receipt, not later allocations.
- Use MongoDB backups (for example, scheduled `mongodump` or Atlas backups) for recovery. CSV exports are reports, not full database backups. Test restore procedures before entering real stock.
- The app starts without sample business records. A database previously filled with demo records still contains them. Use a fresh MongoDB database for a clean start. The database-cleaning script deletes records and is not part of setup.
- Live database workflow verification and actual printer verification must be completed against the deployment environment before production use.

The medicine/batch pair now has a unique database index. If upgrading a database with duplicate batch records, reconcile those duplicates before enabling that index.

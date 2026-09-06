# 💊 PharmaDistro Pro — 4 Standalone Frontends + 1 Unified Backend

An enterprise pharmaceutical distribution ERP system designed with **4 completely separate standalone React + Vite frontends** for each role, powered by a **single unified, secure Express.js + MongoDB + Redis backend API**.

---

## 📂 Project Structure

```
medicine-supplying-software/
│
├── backend/                       [Unified Backend API - Port 5000]
│   ├── src/
│   │   ├── config/                (db.js, redis.js, constants.js)
│   │   ├── controllers/           (auth, sales, purchase, inventory, ledgers, etc.)
│   │   ├── middleware/            (JWT protect, role-based authorize, errors)
│   │   ├── models/                (Mongoose schemas)
│   │   ├── routes/                (Clean REST route handlers)
│   │   ├── services/              (FEFO engine, Unit conversion, Stock, Ledgers, Redis cache)
│   │   ├── utils/                 (seeder.js, withTransaction.js, documentNumber.js)
│   │   └── server.js
│   ├── package.json
│   └── .env                       (MONGO_URI, JWT_SECRET, REDIS_URL, PORT)
│
├── frontend/                      [Admin / Owner Standalone App - Port 5174]
│   ├── src/
│   │   ├── api/                   (Axios client with JWT interceptor)
│   │   ├── context/               (AuthContext for Admin)
│   │   ├── components/            (AdminNavbar)
│   │   ├── pages/                 (AdminLogin, AdminDashboard)
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js             (Port: 5174)
│
├── biller/                        [Sales Biller POS Standalone App - Port 5175]
│   ├── src/
│   │   ├── api/                   (Axios client)
│   │   ├── context/               (AuthContext for Biller)
│   │   ├── components/            (BillerNavbar, InvoicePrintModal A4/A5)
│   │   ├── pages/                 (BillerLogin, FastBillingTerminal)
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js             (Port: 5175)
│
├── warehouse/                     [Warehouse & Stock Standalone App - Port 5176]
│   ├── src/
│   │   ├── api/                   (Axios client)
│   │   ├── context/               (AuthContext for Warehouse)
│   │   ├── components/            (WarehouseNavbar)
│   │   ├── pages/                 (WarehouseLogin, WarehouseDashboard)
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js             (Port: 5176)
│
└── delivery/                      [Rider Delivery & Recovery App - Port 5177]
    ├── src/
    │   ├── api/                   (Axios client)
    │   ├── context/               (AuthContext for Rider)
    │   ├── components/            (DeliveryNavbar)
    │   ├── pages/                 (DeliveryLogin, DeliveryDashboard)
    │   ├── App.jsx
    │   └── main.jsx
    ├── package.json
    └── vite.config.js             (Port: 5177)
```

---

## ✅ Seeder & Sample Data

The robust `seeder.js` (`backend/src/utils/seeder.js`, run via `npm run seed`) populates:

- **4 Role Users** — Admin, Biller, Warehouse, Delivery.
- **5 Top Pharma Companies** — GSK, Getz Pharma, Abbott, Searle, Highnoon.
- **12 Real Medicines** — Panadol 500mg, Panadol Extra, Augmentin 625mg, Risek 20mg, Arinac Forte, Calpol 6 Suspension, Flagyl 400mg, Nexium 40mg, Voltaren Gel 1%, Becosules, Panadol Drops, Asthalin Inhaler — each with **whole-box packaging** (`1 carton = boxesPerCarton boxes`) and **per-box wholesale rates** (Cost / TP / MRP per box).
- **NO dummy sales/purchase history** — the seeder only creates masters + stock + opening khata; sales history starts completely empty so you can enter your real business data.
- **Multiple active batches per medicine** with varying expiry dates, including:
  - near-expiry batches (16–70 days),
  - mid & long-dated batches,
  - **expired leftover batches** on fast movers (expiry-loss radar testing),
  - deliberately **low-stock** items (Voltaren Gel, Asthalin Inhaler) and one **out-of-stock** item (Panadol Drops) for reorder alerts.
- **10 Medical Stores** across 5 delivery routes (Saddar, Gulshan, Defence, North Nazimabad, Clifton) with realistic credit limits and **opening balances synced as customer ledger entries**.

---

## 🚀 How to Run the Applications

### Step 0: Prerequisites
- **Node.js 18+** and **MongoDB** running locally (`mongodb://127.0.0.1:27017`).
- Redis is **optional** — the backend automatically falls back to an in-memory cache when Redis is unavailable.

### Step 1: Start the Backend Server
```bash
cd backend
npm install
npm run seed      # Seeds masters + batch stock + opening khata (NO dummy sales/purchase history)
npm run dev       # Starts backend API on http://localhost:5000 (node --watch)
# or: npm run dev:nodemon   (nodemon with hot reload)
```

> ⚠️ **Note:** The entry file is `src/server.js` — run it via the npm scripts above (or `nodemon src/server.js`), not `nodemon .\server.js`.

#### Troubleshooting: `EADDRINUSE: port 5000 already in use`
Another backend instance is still running. Kill it and start again:
```powershell
netstat -ano | findstr :5000
taskkill /F /PID <PID_FROM_ABOVE>
```

### Step 2: Run Any / All Frontend Apps in Separate Terminals

#### 1. Admin / Owner Portal (Port 5174)
```bash
cd frontend
npm install
npm run dev       # Opens on http://localhost:5174
```
- **Login**: `admin@pharma.com` / `admin123` (or username `admin`)
- **Features**: Profit Margins %, Daily Sales Breakdown, Udhaar Aging (1–15, 16–30, 30+ Days), Fast & Slow Moving Items, Medical Stores Master, Pharma Companies Master, Daily Expense Book, Payment receipts (auto-settled against oldest khata bills).

#### 2. Biller / Fast Wholesale POS (Port 5175)
```bash
cd biller
npm install
npm run dev       # Opens on http://localhost:5175
```
- **Login**: `biller@pharma.com` / `biller123` (or username `biller`)
- **Features**: Ultra-fast POS, Hotkeys (`F4` Search, `Enter` Add), **whole-box selling only** (no strips/loose tablets — a supplier trades cartons ⇄ boxes), FEFO Auto-batch engine (with per-batch manual override), Credit limit warnings, Scheme bonus boxes (e.g. 10+1), A4/A5 Wholesale Tax Invoice Printer.

#### 3. Warehouse & Store Management (Port 5176)
```bash
cd warehouse
npm install
npm run dev       # Opens on http://localhost:5176
```
- **Login**: `warehouse@pharma.com` / `warehouse123` (or username `warehouse`)
- **Features**: Stock Inward Purchase Bills (with Batch, Expiry, TP, MRP, Scheme Bonus), Multi-batch stock inventory, 30/60/90 Days Expiry Radar, Low Stock & Reorder Alerts, Damaged / Leaked stock adjustment.

#### 4. Rider Delivery & Cash Collection (Port 5177)
```bash
cd delivery
npm install
npm run dev       # Opens on http://localhost:5177
```
- **Login**: `delivery@pharma.com` / `delivery123` (or username `delivery`)
- **Features**: Route-wise gate pass dispatch sheet, Store drop-off list, Call store, Mark Delivered / Partial / Cancelled, Real-time Cash Collection **auto-synced to the Medical Store's khata** (oldest-bill settlement, double-post protected).

---

## 🔐 Role Access Matrix

| App Name | Folder | Port | Allowed Roles | Default Login |
|---|---|---|---|---|
| Admin / Owner | `frontend` | `5174` | `admin` | `admin@pharma.com` / `admin123` |
| Biller POS | `biller` | `5175` | `biller`, `admin` | `biller@pharma.com` / `biller123` |
| Warehouse | `warehouse` | `5176` | `warehouse`, `admin` | `warehouse@pharma.com` / `warehouse123` |
| Delivery | `delivery` | `5177` | `delivery`, `admin` | `delivery@pharma.com` / `delivery123` |

> Login accepts **either the email or the username**. New staff accounts can be created via the **Register** form on the Admin portal or `POST /api/auth/register`.

---

## 🛡️ Data Integrity & Core Business Logic

- **Atomic transactions**: Sales invoicing, purchase inward, returns and payments run inside MongoDB replica-set transactions (`session.withTransaction`) with automatic fallback to sequential mode when running on a standalone `mongod`.
- **Unit System (Whole Boxes)**: This supplier sells in **whole boxes only**. Stock is stored in boxes; a carton is just `boxesPerCarton` boxes and only appears when receiving inward stock from a pharma company (`Cartons × BoxesPerCarton + Boxes`). Strips / loose tablets are not traded anywhere.
- **FEFO Engine**: Sales allocation picks the nearest-expiry batch first — **expired or damaged/quarantined batches can never be sold**.
- **Double-Entry Ledgers**: Customer (receivable) and Company (payable) ledgers, partial payments, cash/cheque/bank entries, and aging analysis. Payments are automatically applied against the customer's **oldest open credit bills** so balances and aging never drift.
- **Two-Way Returns**: Sales returns restore sellable stock (expired/damaged goods go to quarantine) and issue Credit Notes; purchase/expiry claims deduct stock and issue Debit Notes against the manufacturer's ledger.

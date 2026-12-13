import dashboard from '../../src/routes/dashboardRoutes.js';
import returns from '../../src/routes/returnRoutes.js';
import expenses from '../../src/routes/expenseRoutes.js';
import express from 'express';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { errorHandler } from '../../src/middleware/errorMiddleware.js';
import auth from '../../src/routes/authRoutes.js';
import reports from '../../src/routes/reportRoutes.js';
import sales from '../../src/routes/salesRoutes.js';
import users from '../../src/routes/userRoutes.js';
import backups from '../../src/routes/backupRoutes.js';
import imports from '../../src/routes/importRoutes.js';
import ledger from '../../src/routes/ledgerRoutes.js';
import business from '../../src/routes/businessRoutes.js';
import inventory from '../../src/routes/inventoryRoutes.js';
import medicines from '../../src/routes/medicineRoutes.js';
import purchases from '../../src/routes/purchaseRoutes.js';
import customers from '../../src/routes/customerRoutes.js';

const app = express();
for (const [path, router] of Object.entries({ auth, dashboard, reports, sales, returns, expenses, users, backups, imports, ledgers: ledger, 'business-profile': business, inventory, medicines, purchases, customers })) {
  app.use('/api/' + path, router);
}
app.use(errorHandler);

// Exercise Express routing and middleware without opening a network listener.
export function request(method, url, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const socket = new Duplex({ read() {}, write(_chunk, _encoding, done) { done(); } });
    const req = new IncomingMessage(socket);
    req.url = url;
    req.method = method;
    if (token) req.headers.authorization = 'Bearer ' + token;
    req.body = body;
    const res = new ServerResponse(req);
    res.end = content => {
      try {
        const raw = String(content || '');
        resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null });
      } catch (error) { reject(error); }
      finally { socket.destroy(); }
    };
    app(req, res);
  });
}

export const staffRestricted = [
  ['GET', '/api/reports/daily-sales'],
  ['GET', '/api/reports/monthly-activity?month=2026-12'],
  ['POST', '/api/sales/507f1f77bcf86cd799439011/cancel'],
  ['PATCH', '/api/sales/507f1f77bcf86cd799439011'],
  ['POST', '/api/users'],
  ['GET', '/api/backups'],
  ['POST', '/api/imports/stock/confirm'],
  ['PUT', '/api/business-profile'],
  ['POST', '/api/inventory/adjust-damaged']
];

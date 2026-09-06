import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import morgan from 'morgan';
import { connectDB } from './config/db.js';
import { initOwner } from './config/initOwner.js';
import { initRedis } from './services/cacheService.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';

import authRoutes from './routes/authRoutes.js';
import companyRoutes from './routes/companyRoutes.js';
import medicineRoutes from './routes/medicineRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import purchaseRoutes from './routes/purchaseRoutes.js';
import salesRoutes from './routes/salesRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import returnRoutes from './routes/returnRoutes.js';
import ledgerRoutes from './routes/ledgerRoutes.js';
import expenseRoutes from './routes/expenseRoutes.js';
import deliveryRoutes from './routes/deliveryRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';

dotenv.config();

// ── Process-level crash guards: the server never dies silently ─────────────
process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
  console.error('[Process] Shutting down due to uncaught exception...');
  process.exit(1);
});

const app = express();

// ── Initialize DB (single database: medicine_supplier), Owner & Cache ─────
await connectDB();
await initOwner();
initRedis();

// ── Middlewares ─────────────────────────────────────────────────────────────
app.set('trust proxy', 1);
app.use(cors({
  origin: [
    'http://localhost:5174', 'http://127.0.0.1:5174',
    'http://localhost:5175', 'http://127.0.0.1:5175',
    'http://localhost:5176', 'http://127.0.0.1:5176',
    'http://localhost:5177', 'http://127.0.0.1:5177'
  ],
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// ── API Health Check ────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'online',
    system: 'Medicine Supplier & Pharma Distribution System',
    database: 'medicine_supplier',
    timestamp: new Date().toISOString()
  });
});

// ── API Routes ──────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/medicines', medicineRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/returns', returnRoutes);
app.use('/api/ledgers', ledgerRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);

// ── Error Handlers ──────────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log('═══════════════════════════════════════════════════════');
  console.log(`[Pharma Backend] Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  console.log(`[Pharma Backend] API Base: http://localhost:${PORT}/api`);
  console.log('═══════════════════════════════════════════════════════');
});

// Friendly handling for the most common dev startup error instead of a
// scary stack-trace crash (EADDRINUSE = another instance is still running)
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('───────────────────────────────────────────────────────');
    console.error(`[Pharma Backend] ✖ Port ${PORT} is already in use!`);
    console.error('  Another backend instance is probably still running.');
    console.error('  Fix it (Windows):   netstat -ano | findstr :5000');
    console.error('                      taskkill /F /PID <PID_FROM_ABOVE>');
    console.error(`  Or use another port:  PORT=5001`);
    console.error('───────────────────────────────────────────────────────');
    process.exit(1);
  }
  throw err;
});

// Graceful shutdown on CTRL+C / SIGTERM
const shutdown = (signal) => {
  console.log(`\n[Process] ${signal} received. Closing server gracefully...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

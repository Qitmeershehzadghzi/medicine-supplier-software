import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import morgan from 'morgan';
import { connectDB } from './config/db.js';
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
  if (!process.env.VERCEL) {
    process.exit(1);
  }
});

const app = express();

// ── Middlewares ─────────────────────────────────────────────────────────────
app.set('trust proxy', 1);

// Flexible CORS: Allow localhost ports & all Vercel deployed frontends
app.use(cors({
  origin: true,
  credentials: true
}));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  app.use(morgan('dev'));
}

// ── Ensure Database & Owner Connection Middleware (Serverless-Safe) ─────────
app.use(async (req, res, next) => {
  try {
    await connectDB();
  } catch (err) {
    console.error('[DB Middleware Error]:', err.message);
    return res.status(503).json({ success: false, message: 'Database unavailable' });
  }
  return next();
});

// Non-blocking Redis init
try {
  initRedis();
} catch (e) {
  // Suppress serverless redis warning
}

// ── Root / Health Checks ───────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Medicine Supplier & Pharma Distribution API Server is Running!',
    environment: process.env.VERCEL ? 'Vercel Serverless' : (process.env.NODE_ENV || 'development'),
    database: 'medicine_supplier',
    timestamp: new Date().toISOString()
  });
});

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

// ── Start Server Locally (Only when NOT running inside Vercel Serverless) ────
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;

  const server = app.listen(PORT, async () => {
    console.log('═══════════════════════════════════════════════════════');
    console.log(`[Pharma Backend] Server running on port ${PORT}`);
    console.log(`[Pharma Backend] API Base: http://localhost:${PORT}/api`);
    console.log('═══════════════════════════════════════════════════════');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error('───────────────────────────────────────────────────────');
      console.error(`[Pharma Backend] ✖ Port ${PORT} is already in use!`);
      console.error('───────────────────────────────────────────────────────');
      process.exit(1);
    }
    throw err;
  });

  const shutdown = (signal) => {
    console.log(`\n[Process] ${signal} received. Closing server gracefully...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export default app;

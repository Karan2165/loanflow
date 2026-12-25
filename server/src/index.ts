import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { seedIfEmpty } from './db/seed.js';
import { errorHandler } from './middleware/errorHandler.js';
import { startReminderScheduler, stopReminderScheduler } from './jobs/scheduler.js';
import { closeDb } from './db/connection.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import personsRoutes from './routes/persons.js';
import loansRoutes from './routes/loans.js';
import paymentsRoutes from './routes/payments.js';
import remindersRoutes from './routes/reminders.js';
import settingsRoutes from './routes/settings.js';
import backupsRoutes from './routes/backups.js';
import usersRoutes from './routes/users.js';

// Initialize schema, default admin, and realistic sample data on first boot
seedIfEmpty();

const app = express();

app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: config.isProd ? config.appOrigin : true,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Static profile photos
app.use('/uploads', express.static(config.uploadsDir, { maxAge: '7d' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/persons', personsRoutes);
app.use('/api/loans', loansRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/reminders', remindersRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/backups', backupsRoutes);
app.use('/api/users', usersRoutes);

// Serve built frontend in production (or whenever client/dist exists)
if (fs.existsSync(config.clientDistDir)) {
  app.use(express.static(config.clientDistDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      next();
      return;
    }
    res.sendFile(path.join(config.clientDistDir, 'index.html'));
  });
}

app.use('/api/{*splat}', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use(errorHandler);

startReminderScheduler();

const server = app.listen(config.port, () => {
  console.log(`\n🚀 LoanFlow API server running at http://localhost:${config.port}`);
  console.log(`   Admin email: ${config.adminEmail}`);
});

function shutdown() {
  stopReminderScheduler();
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

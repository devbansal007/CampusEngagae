import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env, getIntegrationStatus } from './server/config/env';
import { getActiveDbMode, initDatabase } from './server/db/store';
import { apiRateLimiter, verifyCsrfForCookieMutations } from './server/middleware/auth';
import adminRoutes from './server/routes/admin';
import announcementRoutes from './server/routes/announcements';
import authRoutes from './server/routes/auth';
import eventRoutes from './server/routes/events';
import registrationRoutes from './server/routes/registrations';

async function startServer() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  const configuredFrontendOrigins = env.frontendUrl
    ? env.frontendUrl
        .split(',')
        .map((u) => u.trim().replace(/\/$/, ''))
        .filter(Boolean)
    : [];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (
          origin === env.appUrl ||
          configuredFrontendOrigins.includes(origin) ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:') ||
          origin.endsWith('.vercel.app') ||
          origin.endsWith('.onrender.com') ||
          origin.endsWith('.run.app')
        ) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use('/api', apiRateLimiter, verifyCsrfForCookieMutations);

  // Serve locally uploaded posters when Cloudinary is not configured
  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir));

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      status: 'ok',
      integrations: getIntegrationStatus(getActiveDbMode()),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/registrations', registrationRoutes);
  app.use('/api/announcements', announcementRoutes);
  app.use('/api/admin', adminRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ success: false, message: 'API endpoint not found.' });
  });

  // Centralized error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[CampusConnect Error]', err.message);
    res.status(500).json({
      success: false,
      message: env.nodeEnv === 'production' ? 'An unexpected server error occurred.' : err.message,
    });
  });

  if (env.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`[CampusConnect] Server running at http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[CampusConnect] Fatal startup error:', err);
  process.exit(1);
});

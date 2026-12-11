import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { eventBus } from './backend/events';
import { aiRouter } from './backend/routes/aiRoutes';
import { analyticsRouter } from './backend/routes/analyticsRoutes';
import { authRouter } from './backend/routes/authRoutes';
import { listingRouter } from './backend/routes/listingRoutes';
import { matchRouter } from './backend/routes/matchRoutes';
import { volunteerRouter } from './backend/routes/volunteerRoutes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // --- Modular Backend API Routers ---
  app.use('/api/auth', authRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/listings', listingRouter);
  app.use('/api/matches', matchRouter);
  app.use('/api/volunteer', volunteerRouter);
  app.use('/api/analytics', analyticsRouter);

  // --- Real-Time Server-Sent Events Stream ---
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const unsubscribe = eventBus.subscribe((event) => {
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    });

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  // --- Frontend Serving (Vite Dev Middleware or Production Dist) ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SevaBhojj server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SevaBhojj server:', err);
  process.exit(1);
});

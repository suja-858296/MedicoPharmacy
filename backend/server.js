import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase, getStorageMode } from './config/db.js';
import pharmacyRoutes from './routes/pharmacyRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, '../frontend');
const FRONTEND_DIST = path.resolve(FRONTEND_DIR, 'dist');

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Explicit origin CORS for standalone MERN backend/frontend separation (never wildcard '*')
  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    return next();
  });

  await connectDatabase();

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', storageMode: getStorageMode() });
  });

  app.use('/api', pharmacyRoutes);

  // Embedded frontend support when launched via root `npm run dev` / `npm start`
  const embedFrontend = process.env.EMBED_FRONTEND === 'true';
  if (embedFrontend) {
    if (process.env.NODE_ENV === 'production' && fs.existsSync(FRONTEND_DIST)) {
      app.use(express.static(FRONTEND_DIST));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        return res.sendFile(path.resolve(FRONTEND_DIST, 'index.html'));
      });
    } else if (fs.existsSync(FRONTEND_DIR)) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        configFile: path.resolve(FRONTEND_DIR, 'vite.config.js'),
        root: FRONTEND_DIR,
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    }
  }

  // Centralized error handler (never leaks stack traces to clients)
  app.use((err, _req, res, _next) => {
    console.error('[VeridianRx API Error]', err?.message || err);
    if (res.headersSent) return;
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  const port = Number(process.env.PORT || (embedFrontend ? 3000 : 5000));
  app.listen(port, '0.0.0.0', () => {
    console.log(`VeridianRx MERN Server listening on http://0.0.0.0:${port} (storage: ${getStorageMode()})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VeridianRx backend:', err);
  process.exit(1);
});

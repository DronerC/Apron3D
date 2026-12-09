import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  findNearestAirports,
  loadAirportsIndex,
  queryAirports,
} from './server/airportsIndex.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.DEFAULT_APP_PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface StoredModel {
  id: string;
  filename: string;
  buffer: Buffer;
  createdAt: number;
  expiresAt: number;
}

const TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_STORED_FILES = 40;
const modelStore = new Map<string, StoredModel>();

function cleanupExpiredModels() {
  const now = Date.now();
  for (const [id, entry] of modelStore.entries()) {
    if (entry.expiresAt <= now) {
      modelStore.delete(id);
    }
  }
  while (modelStore.size > MAX_STORED_FILES) {
    const oldestKey = modelStore.keys().next().value;
    if (!oldestKey) break;
    modelStore.delete(oldestKey);
  }
}

function sanitizeFilename(raw: string): string {
  const base = raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96);
  if (!base) return 'ICAO_Stand_Sign.3mf';
  return base.toLowerCase().endsWith('.3mf') ? base : `${base}.3mf`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Pre-warm the 49k+ global airport index on boot (~25ms)
  const airportIdx = loadAirportsIndex();

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storedModels: modelStore.size,
      totalAirports: airportIdx.airports.length,
    });
  });

  // Serve pre-built Cloudflare Pages Direct Upload ZIP (only in dev/preview host)
  const cfZipPath = path.resolve(__dirname, 'apron3d-cloudflare-pages.zip');
  const distDirCheck = path.resolve(__dirname, 'dist');
  app.head('/api/cloudflare-zip', (_req, res) => {
    if (fs.existsSync(cfZipPath) || fs.existsSync(path.join(distDirCheck, 'index.html'))) {
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).end();
    } else {
      res.status(404).end();
    }
  });
  app.get('/api/cloudflare-zip', async (_req, res) => {
    try {
      let zipBuffer: Buffer;
      if (fs.existsSync(cfZipPath)) {
        zipBuffer = fs.readFileSync(cfZipPath);
      } else if (fs.existsSync(path.join(distDirCheck, 'index.html'))) {
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        const addDir = (dirPath: string, relBase = '') => {
          for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
            const full = path.join(dirPath, entry.name);
            const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
            if (entry.isDirectory()) addDir(full, rel);
            else if (entry.isFile()) {
              const isCompressed = entry.name.endsWith('.zip') || entry.name.endsWith('.gz');
              zip.file(rel, fs.readFileSync(full), {
                compression: isCompressed ? 'STORE' : 'DEFLATE',
                compressionOptions: isCompressed ? undefined : { level: 9 },
              });
            }
          }
        };
        addDir(distDirCheck);
        zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
        fs.writeFileSync(cfZipPath, zipBuffer);
      } else {
        res.status(404).json({ error: 'Build output not found. Run npm run build:cf first.' });
        return;
      }

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="apron3d-cloudflare-pages.zip"');
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build Cloudflare ZIP',
      });
    }
  });

  // Global Airports Cascading Filter APIs (Continent -> Country -> Region -> Airports)
  app.get('/api/airports/continents', (_req, res) => {
    const idx = loadAirportsIndex();
    res.json({
      totalAirports: idx.airports.length,
      totalCountries: idx.allCountries.length,
      items: idx.continents,
    });
  });

  app.get('/api/airports/countries', (req, res) => {
    const idx = loadAirportsIndex();
    const continent = String(req.query.continent || '').trim().toUpperCase();
    const items = continent
      ? idx.countriesByContinent.get(continent) ?? []
      : idx.allCountries;
    res.json({ items });
  });

  app.get('/api/airports/regions', (req, res) => {
    const idx = loadAirportsIndex();
    const country = String(req.query.country || '').trim().toUpperCase();
    const items = country ? idx.regionsByCountry.get(country) ?? [] : [];
    res.json({ items });
  });

  app.get('/api/airports/nearest', (req, res) => {
    const lat = parseFloat(String(req.query.lat ?? ''));
    const lon = parseFloat(String(req.query.lon ?? ''));
    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Invalid lat/lon coordinates.' });
      return;
    }
    const items = findNearestAirports(lat, lon, 6);
    res.json({ items });
  });

  app.get('/api/airports', (req, res) => {
    const result = queryAirports({
      continent: typeof req.query.continent === 'string' ? req.query.continent : undefined,
      country: typeof req.query.country === 'string' ? req.query.country : undefined,
      region: typeof req.query.region === 'string' ? req.query.region : undefined,
      size: typeof req.query.size === 'string' ? req.query.size : 'all',
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      limit: typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 50,
      offset: typeof req.query.offset === 'string' ? parseInt(req.query.offset, 10) : 0,
    });
    res.json(result);
  });

  // Upload generated .3mf binary so Bambu Studio (`bambustudio://open?file=...`)
  // and cross-device mobile->desktop links can download it via HTTPS
  app.post(
    '/api/export-3mf',
    express.raw({ type: ['application/octet-stream', 'model/3mf', 'application/zip'], limit: '15mb' }),
    (req, res) => {
      cleanupExpiredModels();
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 32) {
        res.status(400).json({ error: 'Invalid or empty 3MF payload.' });
        return;
      }

      // Verify ZIP magic bytes (PK\x03\x04) since 3MF is an OPC ZIP archive
      if (body[0] !== 0x50 || body[1] !== 0x4b) {
        res.status(400).json({ error: 'Payload is not a valid 3MF ZIP archive.' });
        return;
      }

      const rawName = String(req.header('x-filename') || 'ICAO_Stand_Sign.3mf');
      const filename = sanitizeFilename(rawName);
      const id = crypto.randomBytes(8).toString('hex');
      const now = Date.now();
      const expiresAt = now + TTL_MS;

      modelStore.set(id, {
        id,
        filename,
        buffer: body,
        createdAt: now,
        expiresAt,
      });

      const proto = (req.header('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
      const host = req.header('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
      const baseUrl = process.env.APP_URL?.replace(/\/$/, '') || `${proto}://${host}`;
      const downloadUrl = `${baseUrl}/api/files/${id}/${encodeURIComponent(filename)}`;
      const bambuUrl = `bambustudio://open?file=${encodeURIComponent(downloadUrl)}`;

      res.json({
        id,
        filename,
        sizeBytes: body.length,
        downloadUrl,
        bambuUrl,
        expiresAt,
      });
    }
  );

  // Serve hosted .3mf model for Bambu Studio protocol & cross-device download
  app.get('/api/files/:id/:filename', (req, res) => {
    cleanupExpiredModels();
    const { id } = req.params;
    const entry = modelStore.get(id);
    if (!entry) {
      res.status(404).json({ error: '3MF model expired or not found. Please regenerate.' });
      return;
    }

    res.setHeader('Content-Type', 'model/3mf');
    res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
    res.setHeader('Content-Length', String(entry.buffer.length));
    res.setHeader('Cache-Control', 'public, max-age=1800');
    res.send(entry.buffer);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Apron3D server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

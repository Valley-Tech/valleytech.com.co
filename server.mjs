import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

/**
 * Servidor estático de valleytech-site (sin dependencias) para Railway.
 *
 *  - Sirve /public con gzip, caché y cabeceras de seguridad.
 *  - /config.js se genera desde las variables de entorno, así el sitio sabe
 *    dónde está el CRM sin recompilar nada:
 *      CRM_URL        https://crm-xxxx.up.railway.app  (obligatoria)
 *      WHATSAPP       573225435157
 *      META_BADGE     tech_provider | member | business_partner (este último solo con la insignia oficial de Meta)
 *      PORT           lo pone Railway
 */
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT || 8080);
const CRM_URL = (process.env.CRM_URL || 'http://localhost:3000').replace(/\/$/, '');
const WHATSAPP = (process.env.WHATSAPP || '573225435157').replace(/\D/g, '');
const META_BADGE = process.env.META_BADGE || 'tech_provider';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.woff2': 'font/woff2',
};

function send(req, res, status, body, type, { cache = 'no-cache' } = {}) {
  const headers = {
    'Content-Type': type,
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  };
  const compressible = /^text\/|json|svg|javascript|xml/.test(type);
  if (compressible && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && body.length > 1024) {
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
    body = zlib.gzipSync(body);
  }
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let pathname = decodeURIComponent(url.pathname);

  if (pathname === '/health') return send(req, res, 200, Buffer.from('ok'), 'text/plain; charset=utf-8');
  if (pathname === '/config.js') {
    const js = `window.VT_CONFIG=${JSON.stringify({ crmUrl: CRM_URL, apiBase: CRM_URL, whatsapp: WHATSAPP, metaBadge: META_BADGE })};`;
    return send(req, res, 200, Buffer.from(js), 'text/javascript; charset=utf-8');
  }
  // Rutas bonitas: /planes → index.html#planes, /registro → registro.html, /terminos, /privacidad
  if (pathname === '/') pathname = '/index.html';
  if (!path.extname(pathname)) pathname = `${pathname.replace(/\/$/, '')}.html`;

  const file = path.normalize(path.join(root, pathname));
  if (!file.startsWith(root)) return send(req, res, 403, Buffer.from('Prohibido'), 'text/plain; charset=utf-8');

  fs.readFile(file, (err, data) => {
    if (err) {
      return fs.readFile(path.join(root, '404.html'), (e2, nf) => send(req, res, 404, nf ?? Buffer.from('No encontrado'), 'text/html; charset=utf-8'));
    }
    const ext = path.extname(file).toLowerCase();
    const type = TYPES[ext] ?? 'application/octet-stream';
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=86400, stale-while-revalidate=604800';
    send(req, res, 200, data, type, { cache });
  });
});

server.listen(PORT, () => console.log(`valleytech-site escuchando en :${PORT} · CRM_URL=${CRM_URL}`));

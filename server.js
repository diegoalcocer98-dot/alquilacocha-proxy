const http  = require('http');
const https = require('https');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;

// Solo se permite pedir iCal de dominios Airbnb
const ALLOWED_HOST = /^(www\.)?airbnb\.(com|[a-z]{2}|com\.[a-z]{2})$/;

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  const reqUrl = new URL(req.url, `http://localhost`);

  if (reqUrl.pathname !== '/ical') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('AlquilaCocha iCal Proxy — OK\nUso: GET /ical?url=<airbnb-ical-url>');
  }

  const target = reqUrl.searchParams.get('url');
  if (!target) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    return res.end('Falta el parámetro ?url=');
  }

  let targetUrl;
  try { targetUrl = new URL(target); } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    return res.end('URL inválida');
  }

  if (targetUrl.protocol !== 'https:') {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    return res.end('Solo se permiten URLs HTTPS');
  }

  if (!ALLOWED_HOST.test(targetUrl.hostname)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end(`Bloqueado: solo URLs iCal de airbnb.com. Host recibido: ${targetUrl.hostname}`);
  }

  const options = {
    hostname: targetUrl.hostname,
    path: targetUrl.pathname + targetUrl.search,
    method: 'GET',
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AlquilaCochaSync/1.0)' },
    timeout: 15000,
  };

  const proxyReq = https.request(options, (proxyRes) => {
    if (proxyRes.statusCode >= 300 && proxyRes.statusCode < 400 && proxyRes.headers.location) {
      res.writeHead(proxyRes.statusCode, { 'Location': proxyRes.headers.location });
      return res.end();
    }
    res.writeHead(proxyRes.statusCode, {
      'Content-Type': proxyRes.headers['content-type'] || 'text/calendar; charset=utf-8',
    });
    proxyRes.pipe(res);
  });

  proxyReq.on('timeout', () => {
    proxyReq.destroy();
    if (!res.headersSent) { res.writeHead(504, { 'Content-Type': 'text/plain' }); }
    res.end('Timeout al obtener el calendario de Airbnb');
  });

  proxyReq.on('error', (err) => {
    if (!res.headersSent) { res.writeHead(502, { 'Content-Type': 'text/plain' }); }
    res.end('Error del proxy: ' + err.message);
  });

  proxyReq.end();
}).listen(PORT, () => {
  console.log(`AlquilaCocha iCal proxy escuchando en puerto ${PORT}`);
});

const express = require('express');
const morgan = require('morgan');
const winston = require('winston');
const client = require('prom-client');
const bodyParser = require('body-parser');
const path = require('path');

// Logging
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [new winston.transports.Console()],
});

// Metrics
const register = new client.Registry();
client.collectDefaultMetrics({ register });
const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
});
register.registerMetric(httpRequestDuration);

const apiCounter = new client.Counter({
  name: 'node_app_api_calls_total',
  help: 'Total API calls by endpoint',
  labelNames: ['endpoint', 'method'],
});
register.registerMetric(apiCounter);

const app = express();
const PORT = process.env.PORT || 3000;
const MESSAGE = process.env.MESSAGE || 'Hello from Node.js on Kubernetes!';
let clickCount = 0;

// Parsers & access logs
app.use(bodyParser.json());
app.use(morgan('combined', { stream: { write: (msg) => logger.info('http_access', { message: msg.trim() }) } }));

// Static UI
app.use(express.static(path.join(__dirname, '..', 'public')));

// Request timing -> histogram
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const diff = Number(process.hrtime.bigint() - start) / 1e9;
    const route = req.route ? req.route.path : req.path;
    httpRequestDuration.labels(req.method, route, res.statusCode.toString()).observe(diff);
  });
  next();
});

// API
app.get('/api/time', (_req, res) => {
  apiCounter.labels('/api/time', 'GET').inc();
  res.json({ now: new Date().toISOString(), pod: process.env.HOSTNAME || 'unknown' });
});

app.post('/api/echo', (req, res) => {
  apiCounter.labels('/api/echo', 'POST').inc();
  logger.info('echo', { body: req.body });
  res.json({ received: req.body || null });
});

app.post('/api/click', (_req, res) => {
  apiCounter.labels('/api/click', 'POST').inc();
  clickCount += 1;
  logger.info('click', { clickCount });
  res.json({ clickCount });
});

app.get('/api/cpu-burn', (req, res) => {
  apiCounter.labels('/api/cpu-burn', 'GET').inc();
  const ms = Math.min(parseInt(req.query.ms || '500', 10), 10000);
  const end = Date.now() + ms;
  while (Date.now() < end) { Math.sqrt(Math.random() * Math.random()); }
  res.json({ burnedMs: ms });
});

// Health & Metrics
app.get('/healthz', (_req, res) => res.status(200).send('ok'));
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Root JSON + UI
app.get('/api', (_req, res) => res.json({ ok: true, message: MESSAGE, time: new Date().toISOString() }));
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

// SSE events
app.get('/events', (req, res) => {
  apiCounter.labels('/events', 'GET').inc();
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  const push = () => res.write(`data: ${JSON.stringify({ now: new Date().toISOString(), clickCount })}\n\n`);
  const id = setInterval(push, 2000);
  req.on('close', () => clearInterval(id));
  push();
});

app.listen(PORT, () => logger.info('server_start', { port: PORT }));

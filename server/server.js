import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { connectDB, dbState } from './config/db.js';
import { buildSwaggerSpec } from './config/swagger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { forbidden } from './utils/ApiError.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import userRoutes from './routes/userRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import couponRoutes from './routes/couponRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import chatRoutes from './routes/chat.js';
import adminRoutes from './routes/adminRoutes.js';

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const IS_VERCEL = Boolean(process.env.VERCEL);
const swaggerSpec = buildSwaggerSpec(PORT);

const vercelOrigins = [
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_URL,
]
  .map((host) => String(host || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, ''))
  .filter(Boolean)
  .map((host) => `https://${host}`);

const allowedOrigins = [
  ...new Set([
    ...String(process.env.CLIENT_URL || (!IS_VERCEL ? 'http://localhost:5173' : ''))
      .split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    ...vercelOrigins,
    ...(process.env.NODE_ENV !== 'production'
      ? [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]
      : []),
  ]),
];

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.set('etag', false);
app.use('/api', async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (
    req.path === '/health' ||
    req.path === '/docs' ||
    req.path.startsWith('/docs/') ||
    req.path === '/docs.json'
  ) {
    return next();
  }
  await connectDB();
  return next();
});
app.use(
  cors({
    origin(origin, callback) {
      // Same-origin tools (curl, Postman) send no Origin header.
      const normalized = origin ? origin.replace(/\/+$/, '') : '';
      if (!normalized || allowedOrigins.includes(normalized)) return callback(null, true);
      return callback(forbidden(`Origin ${origin} is not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'production') app.use(morgan('dev'));

app.get('/api/health', async (req, res) => {
  if (dbState() !== 'connected') {
    try {
      await connectDB();
    } catch (error) {
      console.error('[health] database check failed:', error?.message || error);
    }
  }
  const database = dbState();
  res.json({
    success: true,
    message: 'SonicBay API is running',
    data: {
      status: database === 'connected' ? 'ok' : 'degraded',
      environment: process.env.NODE_ENV || 'development',
      database,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

app.get('/api/docs.json', (req, res) => {
  res.json(swaggerSpec);
});

const SWAGGER_CDN_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SonicBay API — Swagger Docs</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    html { box-sizing: border-box; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin: 0; background: #fafafa; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: '/api/docs.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: true,
        docExpansion: 'list',
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: 'StandaloneLayout'
      });
    };
  </script>
</body>
</html>`;

if (IS_VERCEL) {
  app.get(['/api/docs', '/api/docs/'], (req, res) => {
    res.type('html').send(SWAGGER_CDN_HTML);
  });
} else {
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customSiteTitle: 'SonicBay API — Swagger Docs',
      swaggerOptions: {
        persistAuthorization: true,
        docExpansion: 'list',
      },
    }),
  );
}

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/users', userRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/coupons', couponRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);

// Express 5: no `app.get('*')`, a plain middleware handles unknown routes.
app.use(notFoundHandler);
app.use(errorHandler);

async function start() {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`[api] SonicBay API listening on http://localhost:${PORT}`);
      console.log(`[api] Swagger docs: http://localhost:${PORT}/api/docs`);
      console.log(`[api] CORS allows: ${allowedOrigins.join(', ')}`);
    });
  } catch (error) {
    console.error('[api] failed to start:', error.message);
    console.error('[api] check MONGO_URI in server/.env and your MongoDB Atlas IP Access List.');
    process.exit(1);
  }
}

if (!IS_VERCEL) {
  start();
}

export default app;

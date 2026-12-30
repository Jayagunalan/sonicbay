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
const swaggerSpec = buildSwaggerSpec(PORT);
const allowedOrigins = [
  ...new Set([
    ...String(process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
  ]),
];

app.disable('x-powered-by');
app.set('etag', false);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(
  cors({
    origin(origin, callback) {
      // Same-origin tools (curl, Postman) send no Origin header.
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(forbidden(`Origin ${origin} is not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'production') app.use(morgan('dev'));

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'SonicBay API is running',
    data: {
      status: 'ok',
      environment: process.env.NODE_ENV || 'development',
      database: dbState(),
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

app.get('/api/docs.json', (req, res) => {
  res.json(swaggerSpec);
});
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

start();

export default app;

/**
 * {{APP_TITLE}} - API Service
 * Express app (routes and middleware), without the listener
 */
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { config, db, redis, middleware } = require('@{{APP_NAME}}/commons');
const usersRouter = require('./routes/users');
const serversRouter = require('./routes/servers');
const statsRouter = require('./routes/stats');

/**
 * Build the Express app. It does not listen and does not connect to anything,
 * so tests can mount it on an ephemeral port.
 * @returns {import('express').Express}
 */
function createApp() {
  const app = express();

  // Middleware
  app.use(helmet());
  app.use(cors({
    origin: config.dashboard.url,
    credentials: true,
  }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(middleware.requestLogger);

  // Rate limiting
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 100, // Limit each IP to 100 requests per windowMs
    message: { success: false, error: { message: 'Too many requests', code: 'RATE_LIMITED' } },
  });
  app.use('/api/', limiter);

  // Health endpoints (no auth required)
  app.get('/health', async (req, res) => {
    const dbHealthy = await db.healthCheck();
    const redisHealthy = await redis.healthCheck();
    const healthy = dbHealthy && redisHealthy;

    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      service: 'api',
      version: process.env.npm_package_version || '1.0.0',
      services: {
        database: dbHealthy ? 'up' : 'down',
        redis: redisHealthy ? 'up' : 'down',
      },
    });
  });

  app.get('/ready', async (req, res) => {
    const dbHealthy = await db.healthCheck();
    if (dbHealthy) {
      res.status(200).json({ status: 'ready' });
    } else {
      res.status(503).json({ status: 'not ready' });
    }
  });

  app.get('/live', (req, res) => {
    res.status(200).json({ status: 'alive' });
  });

  // API routes (auth required)
  const apiRouter = express.Router();
  apiRouter.use(middleware.apiKeyAuth);

  // Mount route modules
  apiRouter.use('/users', usersRouter);
  apiRouter.use('/servers', serversRouter);
  apiRouter.use('/stats', statsRouter);

  app.use('/api', apiRouter);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: {
        message: 'Not found',
        code: 'NOT_FOUND',
      },
    });
  });

  // Error handler
  app.use(middleware.errorHandler);

  return app;
}

module.exports = { createApp };

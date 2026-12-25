/**
 * {{APP_TITLE}} - API Service
 * Express REST API for bot management
 */
// Loads .env before commons reads process.env. Must stay the first import.
import './env.js';

import { config, logger as baseLogger, db, redis } from '@{{APP_NAME}}/commons';
import { createApp } from './app.js';

// Create service logger
const logger = baseLogger.createLogger('api');

// Create Express app
const app = createApp();

/**
 * Initialize the API service
 */
async function initialize() {
  try {
    logger.info('Starting API service...');

    // Connect to database
    await db.connect();

    // Connect to Redis (if enabled)
    await redis.connect();

    // Start server
    const port = config.api.port;
    // Express 5 passes listen errors (for example EADDRINUSE) to the callback
    app.listen(port, (error) => {
      if (error) {
        logger.error('Failed to start API server', { error: error.message });
        process.exit(1);
      }
      logger.info(`API service listening on port ${port}`);
    });
  } catch (error) {
    logger.error('Failed to initialize API service', { error: error.message });
    process.exit(1);
  }
}

/**
 * Graceful shutdown handler
 */
async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);

  try {
    await redis.disconnect();
    await db.disconnect();
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', { error: error.message });
    process.exit(1);
  }
}

// Handle shutdown signals
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start the service
initialize();
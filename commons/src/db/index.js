/**
 * Prisma database client wrapper with connection pooling
 */
// @prisma/client is CommonJS and its named exports are not statically
// detectable, so take them from the default export.
import prismaClientPackage from '@prisma/client';

const { PrismaClient } = prismaClientPackage;
import config from '../config.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('db');

let prisma = null;

/**
 * Initialize Prisma client with connection pooling
 * @returns {PrismaClient}
 */
function getClient() {
  if (!prisma) {
    prisma = new PrismaClient({
      log: config.app.isDevelopment
        ? [
            { emit: 'event', level: 'query' },
            { emit: 'event', level: 'error' },
            { emit: 'event', level: 'warn' },
          ]
        : [{ emit: 'event', level: 'error' }],
    });

    // Log queries in development
    if (config.app.isDevelopment) {
      prisma.$on('query', (e) => {
        logger.debug(`Query: ${e.query}`, { duration: `${e.duration}ms` });
      });
    }

    prisma.$on('error', (e) => {
      logger.error('Database error', { error: e.message });
    });

    prisma.$on('warn', (e) => {
      logger.warn('Database warning', { warning: e.message });
    });
  }

  return prisma;
}

/**
 * Connect to database
 * @returns {Promise<void>}
 */
async function connect() {
  const client = getClient();
  try {
    await client.$connect();
    logger.info('Connected to database');
  } catch (error) {
    logger.error('Failed to connect to database', { error: error.message });
    throw error;
  }
}

/**
 * Disconnect from database
 * @returns {Promise<void>}
 */
async function disconnect() {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
    logger.info('Disconnected from database');
  }
}

/**
 * Health check for database connection
 * @returns {Promise<boolean>}
 */
async function healthCheck() {
  try {
    const client = getClient();
    await client.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    logger.error('Database health check failed', { error: error.message });
    return false;
  }
}

const db = {
  getClient,
  connect,
  disconnect,
  healthCheck,
  get prisma() {
    return getClient();
  },
};

export { getClient, connect, disconnect, healthCheck };
export default db;
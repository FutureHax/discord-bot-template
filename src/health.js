/**
 * Health check Express app for the bot (liveness, readiness, health)
 */
const express = require('express');
const { db, redis } = require('@{{APP_NAME}}/commons');

/**
 * Build the health app. It does not listen.
 * @param {import('discord.js').Client} client
 * @returns {import('express').Express}
 */
function createHealthApp(client) {
  const app = express();

  // Health check endpoint
  app.get('/health', async (req, res) => {
    const dbHealthy = await db.healthCheck();
    const redisHealthy = await redis.healthCheck();
    const discordHealthy = client.isReady();

    const healthy = dbHealthy && redisHealthy && discordHealthy;

    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      services: {
        database: dbHealthy ? 'up' : 'down',
        redis: redisHealthy ? 'up' : 'down',
        discord: discordHealthy ? 'connected' : 'disconnected',
      },
      discord: discordHealthy
        ? {
            guilds: client.guilds.cache.size,
            user: client.user?.tag,
          }
        : null,
    });
  });

  // Readiness probe
  app.get('/ready', (req, res) => {
    if (client.isReady()) {
      res.status(200).json({ status: 'ready' });
    } else {
      res.status(503).json({ status: 'not ready' });
    }
  });

  // Liveness probe
  app.get('/live', (req, res) => {
    res.status(200).json({ status: 'alive' });
  });

  return app;
}

module.exports = { createHealthApp };

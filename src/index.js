/**
 * {{APP_TITLE}} - Discord Bot Service
 * Main entry point for the Discord bot
 */
const { Client, Events, GatewayIntentBits, Collection } = require('discord.js');
const { config, logger: baseLogger, db, redis } = require('@{{APP_NAME}}/commons');

// Create service logger
const logger = baseLogger.createLogger('bot');

// Initialize Discord client
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent,
  ],
});

// Collections for commands and events
client.commands = new Collection();
client.cooldowns = new Collection();

// Load handlers
const { loadCommands, registerCommands } = require('./loaders/commandLoader');
const { loadEvents } = require('./loaders/eventLoader');
const { createHealthApp } = require('./health');

/**
 * Initialize the bot
 */
async function initialize() {
  try {
    logger.info('Starting {{APP_TITLE}} bot...');

    // Connect to database
    await db.connect();

    // Connect to Redis (if enabled)
    await redis.connect();

    // Load commands and events
    await loadCommands(client);
    await loadEvents(client);

    // Register slash commands once the client is ready. The listener is added
    // before login so the event cannot be missed.
    client.once(Events.ClientReady, async () => {
      await registerCommands(client);
    });

    // Login to Discord
    await client.login(config.discord.token);
  } catch (error) {
    logger.error('Failed to initialize bot', { error: error.message, stack: error.stack });
    process.exit(1);
  }
}

/**
 * Health check Express server
 */
function startHealthServer() {
  const app = createHealthApp(client);

  const port = config.bot.port;
  // Express 5 passes listen errors (for example EADDRINUSE) to the callback
  app.listen(port, (error) => {
    if (error) {
      logger.error('Failed to start health server', { error: error.message });
      process.exit(1);
    }
    logger.info(`Health server listening on port ${port}`);
  });
}

/**
 * Graceful shutdown handler
 */
async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);

  try {
    // Destroy Discord client
    client.destroy();
    logger.info('Discord client disconnected');

    // Disconnect from Redis
    await redis.disconnect();

    // Disconnect from database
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

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', { error: error.message, stack: error.stack });
  shutdown('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', { reason: String(reason) });
});

// Start the bot
startHealthServer();
initialize();
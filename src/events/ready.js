/**
 * Ready event - fired when the bot is connected and ready
 */
import { ActivityType, Events } from 'discord.js';
import { logger as baseLogger } from '@{{APP_NAME}}/commons';

const logger = baseLogger.createLogger('bot');

export default {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    logger.info(`Bot is ready! Logged in as ${client.user.tag}`);
    logger.info(`Serving ${client.guilds.cache.size} guilds`);

    // Set bot presence
    client.user.setPresence({
      activities: [{ name: '/help | {{APP_TITLE}}', type: ActivityType.Watching }],
      status: 'online',
    });
  },
};
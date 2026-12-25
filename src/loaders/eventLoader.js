/**
 * Event loader - dynamically loads event handlers
 */
import fs from 'node:fs';
import path from 'node:path';
import { logger as baseLogger } from '@{{APP_NAME}}/commons';
import { importDefault, isModuleFile } from './commandLoader.js';

const logger = baseLogger.createLogger('events');

const DEFAULT_EVENTS_PATH = path.join(import.meta.dirname, '..', 'events');

/**
 * Load all events from the events directory
 * @param {import('discord.js').Client} client
 * @param {string} [eventsPath] - Directory to load from (defaults to src/events)
 */
async function loadEvents(client, eventsPath = DEFAULT_EVENTS_PATH) {
  if (!fs.existsSync(eventsPath)) {
    logger.warn('Events directory not found');
    return;
  }

  const eventFiles = fs.readdirSync(eventsPath).filter(isModuleFile);
  let loadedCount = 0;

  for (const file of eventFiles) {
    try {
      const event = await importDefault(path.join(eventsPath, file));

      if ('name' in event && 'execute' in event) {
        if (event.once) {
          client.once(event.name, (...args) => event.execute(...args));
        } else {
          client.on(event.name, (...args) => event.execute(...args));
        }
        logger.debug(`Loaded event: ${event.name}`);
        loadedCount++;
      } else {
        logger.warn(`Event ${file} is missing required "name" or "execute" property`);
      }
    } catch (error) {
      logger.error(`Failed to load event ${file}`, { error: error.message });
    }
  }

  logger.info(`Loaded ${loadedCount} events`);
}

export { loadEvents };
/**
 * Command loader - dynamically loads slash commands
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REST, Routes } from 'discord.js';
import { config, logger as baseLogger } from '@{{APP_NAME}}/commons';

const logger = baseLogger.createLogger('commands');

const DEFAULT_COMMANDS_PATH = path.join(import.meta.dirname, '..', 'commands');

/**
 * Import a module by absolute file path and return its default export, or the
 * module namespace when it only has named exports (export const data, ...).
 * @param {string} filePath
 * @returns {Promise<any>}
 */
async function importDefault(filePath) {
  const loaded = await import(pathToFileURL(filePath).href);
  return loaded.default ?? loaded;
}

/**
 * A loadable module file: a .js file that is not a test.
 * @param {string} file
 * @returns {boolean}
 */
function isModuleFile(file) {
  return file.endsWith('.js') && !file.endsWith('.test.js') && !file.endsWith('.spec.js');
}

/**
 * Load all commands from the commands directory
 * @param {import('discord.js').Client} client
 * @param {string} [commandsPath] - Directory to load from (defaults to src/commands)
 */
async function loadCommands(client, commandsPath = DEFAULT_COMMANDS_PATH) {
  if (!fs.existsSync(commandsPath)) {
    logger.warn('Commands directory not found');
    return;
  }

  const commandFiles = fs.readdirSync(commandsPath).filter(isModuleFile);

  for (const file of commandFiles) {
    try {
      const command = await importDefault(path.join(commandsPath, file));

      if ('data' in command && 'execute' in command) {
        client.commands.set(command.data.name, command);
        logger.debug(`Loaded command: ${command.data.name}`);
      } else {
        logger.warn(`Command ${file} is missing required "data" or "execute" property`);
      }
    } catch (error) {
      logger.error(`Failed to load command ${file}`, { error: error.message });
    }
  }

  logger.info(`Loaded ${client.commands.size} commands`);
}

/**
 * Register slash commands with Discord API
 * @param {import('discord.js').Client} client
 */
async function registerCommands(client) {
  const commands = client.commands.map((cmd) => cmd.data.toJSON());

  if (commands.length === 0) {
    logger.warn('No commands to register');
    return;
  }

  const rest = new REST().setToken(config.discord.token);

  try {
    logger.info(`Registering ${commands.length} slash commands...`);

    // Register globally (for production) or to a specific guild (for development)
    if (config.discord.guildId && config.app.isDevelopment) {
      // Guild commands update instantly - good for development
      await rest.put(
        Routes.applicationGuildCommands(config.discord.clientId, config.discord.guildId),
        { body: commands }
      );
      logger.info(`Registered ${commands.length} commands to guild ${config.discord.guildId}`);
    } else {
      // Global commands take up to an hour to propagate
      await rest.put(
        Routes.applicationCommands(config.discord.clientId),
        { body: commands }
      );
      logger.info(`Registered ${commands.length} global commands`);
    }
  } catch (error) {
    logger.error('Failed to register commands', { error: error.message });
  }
}

export { loadCommands, registerCommands, isModuleFile, importDefault };
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
const path = require('node:path');
const { Collection, REST, Routes } = require('discord.js');
const { config } = require('@{{APP_NAME}}/commons');
const { loadCommands, registerCommands, isModuleFile } = require('./commandLoader');

const fixtures = path.join(__dirname, '__fixtures__', 'commands');

function fakeClient() {
  return { commands: new Collection() };
}

describe('isModuleFile', () => {
  it('accepts .js files and skips tests and other files', () => {
    expect(isModuleFile('ping.js')).toBe(true);
    expect(isModuleFile('ping.test.js')).toBe(false);
    expect(isModuleFile('ping.spec.js')).toBe(false);
    expect(isModuleFile('notes.txt')).toBe(false);
  });
});

describe('loadCommands', () => {
  it('loads valid commands and skips invalid, failing, test and non-JS files', async () => {
    const client = fakeClient();

    await loadCommands(client, fixtures);

    expect([...client.commands.keys()].sort()).toEqual(['alpha', 'beta']);
    expect(client.commands.get('beta').cooldown).toBe(1);
    expect(typeof client.commands.get('alpha').execute).toBe('function');
  });

  it('does nothing when the directory does not exist', async () => {
    const client = fakeClient();
    await expect(loadCommands(client, path.join(fixtures, 'missing'))).resolves.toBeUndefined();
    expect(client.commands.size).toBe(0);
  });

  it('loads the real commands directory by default', async () => {
    const client = fakeClient();

    await loadCommands(client);

    expect([...client.commands.keys()].sort()).toEqual(['help', 'ping', 'setup', 'status']);
    for (const command of client.commands.values()) {
      expect(typeof command.execute).toBe('function');
      expect(command.data.toJSON().name).toBe(command.data.name);
    }
  });
});

describe('registerCommands', () => {
  let put;
  const saved = {};

  beforeEach(async () => {
    // No Discord in tests: the REST call is replaced on the prototype.
    put = vi.spyOn(REST.prototype, 'put').mockResolvedValue([]);
    Object.assign(saved, {
      token: config.discord.token,
      clientId: config.discord.clientId,
      guildId: config.discord.guildId,
      isDevelopment: config.app.isDevelopment,
    });
    config.discord.token = 'test-token';
    config.discord.clientId = '111';
  });

  afterEach(() => {
    put.mockRestore();
    config.discord.token = saved.token;
    config.discord.clientId = saved.clientId;
    config.discord.guildId = saved.guildId;
    config.app.isDevelopment = saved.isDevelopment;
  });

  async function loadedClient() {
    const client = fakeClient();
    await loadCommands(client, fixtures);
    return client;
  }

  it('does not call Discord when there are no commands', async () => {
    await registerCommands(fakeClient());
    expect(put).not.toHaveBeenCalled();
  });

  it('registers globally outside development', async () => {
    config.discord.guildId = '222';
    config.app.isDevelopment = false;

    await registerCommands(await loadedClient());

    expect(put).toHaveBeenCalledTimes(1);
    const [route, options] = put.mock.calls[0];
    expect(route).toBe(Routes.applicationCommands('111'));
    expect(options.body.map((command) => command.name).sort()).toEqual(['alpha', 'beta']);
  });

  it('registers to the guild in development when a guild id is set', async () => {
    config.discord.guildId = '222';
    config.app.isDevelopment = true;

    await registerCommands(await loadedClient());

    expect(put.mock.calls[0][0]).toBe(Routes.applicationGuildCommands('111', '222'));
  });

  it('swallows a Discord API failure', async () => {
    config.app.isDevelopment = false;
    put.mockRejectedValue(new Error('401: Unauthorized'));

    await expect(registerCommands(await loadedClient())).resolves.toBeUndefined();
  });
});

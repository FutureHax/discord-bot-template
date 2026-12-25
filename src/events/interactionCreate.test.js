import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
const { Collection, Events, MessageFlags } = require('discord.js');
const interactionCreate = require('./interactionCreate');

function fakeClient(commands = []) {
  const client = { commands: new Collection(), cooldowns: new Collection() };
  for (const command of commands) client.commands.set(command.data.name, command);
  return client;
}

function fakeCommand(name, overrides = {}) {
  return { data: { name }, execute: vi.fn().mockResolvedValue(undefined), ...overrides };
}

/** A chat input interaction: only what the handler reads. */
function fakeInteraction(client, commandName, overrides = {}) {
  return {
    client,
    commandName,
    user: { id: 'user-1', tag: 'ada#0001' },
    guild: { name: 'Guild' },
    guildId: 'guild-1',
    replied: false,
    deferred: false,
    isChatInputCommand: () => true,
    isButton: () => false,
    isStringSelectMenu: () => false,
    isModalSubmit: () => false,
    reply: vi.fn().mockResolvedValue(undefined),
    followUp: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('interactionCreate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('listens for the interaction event', () => {
    expect(interactionCreate.name).toBe(Events.InteractionCreate);
    expect(interactionCreate.once).toBeFalsy();
  });

  it('runs the matching command', async () => {
    const command = fakeCommand('ping');
    const interaction = fakeInteraction(fakeClient([command]), 'ping');

    await interactionCreate.execute(interaction);

    expect(command.execute).toHaveBeenCalledWith(interaction);
    expect(interaction.reply).not.toHaveBeenCalled();
  });

  it('ignores an unknown command without replying', async () => {
    const command = fakeCommand('ping');
    const client = fakeClient([command]);
    const interaction = fakeInteraction(client, 'nope');

    await interactionCreate.execute(interaction);

    expect(command.execute).not.toHaveBeenCalled();
    expect(interaction.reply).not.toHaveBeenCalled();
    expect(client.cooldowns.size).toBe(0);
  });

  describe('cooldowns', () => {
    it('blocks a second use inside the cooldown with an ephemeral notice', async () => {
      const command = fakeCommand('ping', { cooldown: 5 });
      const client = fakeClient([command]);

      await interactionCreate.execute(fakeInteraction(client, 'ping'));
      vi.advanceTimersByTime(2000);
      const second = fakeInteraction(client, 'ping');
      await interactionCreate.execute(second);

      expect(command.execute).toHaveBeenCalledTimes(1);
      expect(second.reply).toHaveBeenCalledWith({
        content: 'Please wait 3.0 more seconds before using `/ping` again.',
        flags: MessageFlags.Ephemeral,
      });
    });

    it('allows the command again once the cooldown has passed', async () => {
      const command = fakeCommand('ping', { cooldown: 5 });
      const client = fakeClient([command]);

      await interactionCreate.execute(fakeInteraction(client, 'ping'));
      vi.advanceTimersByTime(5000);
      await interactionCreate.execute(fakeInteraction(client, 'ping'));

      expect(command.execute).toHaveBeenCalledTimes(2);
    });

    it('defaults to 3 seconds when the command sets no cooldown', async () => {
      const command = fakeCommand('help');
      const client = fakeClient([command]);

      await interactionCreate.execute(fakeInteraction(client, 'help'));
      vi.advanceTimersByTime(2999);
      const blocked = fakeInteraction(client, 'help');
      await interactionCreate.execute(blocked);
      expect(blocked.reply).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1);
      await interactionCreate.execute(fakeInteraction(client, 'help'));
      expect(command.execute).toHaveBeenCalledTimes(2);
    });

    it('tracks users and commands separately', async () => {
      const ping = fakeCommand('ping', { cooldown: 5 });
      const help = fakeCommand('help', { cooldown: 5 });
      const client = fakeClient([ping, help]);

      await interactionCreate.execute(fakeInteraction(client, 'ping'));
      await interactionCreate.execute(fakeInteraction(client, 'ping', { user: { id: 'user-2', tag: 'bob#0002' } }));
      await interactionCreate.execute(fakeInteraction(client, 'help'));

      expect(ping.execute).toHaveBeenCalledTimes(2);
      expect(help.execute).toHaveBeenCalledTimes(1);
    });
  });

  describe('error path', () => {
    const failing = () => fakeCommand('boom', { execute: vi.fn().mockRejectedValue(new Error('kaboom')) });
    const errorMessage = {
      content: 'There was an error executing this command.',
      flags: MessageFlags.Ephemeral,
    };

    it('replies with an ephemeral error when the command throws before replying', async () => {
      const interaction = fakeInteraction(fakeClient([failing()]), 'boom');

      await expect(interactionCreate.execute(interaction)).resolves.toBeUndefined();

      expect(interaction.reply).toHaveBeenCalledWith(errorMessage);
      expect(interaction.followUp).not.toHaveBeenCalled();
    });

    it('follows up instead when the command already replied', async () => {
      const interaction = fakeInteraction(fakeClient([failing()]), 'boom', { replied: true });

      await interactionCreate.execute(interaction);

      expect(interaction.followUp).toHaveBeenCalledWith(errorMessage);
      expect(interaction.reply).not.toHaveBeenCalled();
    });

    it('follows up instead when the command deferred', async () => {
      const interaction = fakeInteraction(fakeClient([failing()]), 'boom', { deferred: true });

      await interactionCreate.execute(interaction);

      expect(interaction.followUp).toHaveBeenCalledWith(errorMessage);
    });
  });

  it('handles buttons, select menus and modals without running a command', async () => {
    const command = fakeCommand('ping');
    const client = fakeClient([command]);
    const base = { isChatInputCommand: () => false, customId: 'thing', values: ['a'] };

    await interactionCreate.execute(fakeInteraction(client, 'ping', { ...base, isButton: () => true }));
    await interactionCreate.execute(fakeInteraction(client, 'ping', { ...base, isStringSelectMenu: () => true }));
    await interactionCreate.execute(fakeInteraction(client, 'ping', { ...base, isModalSubmit: () => true }));

    expect(command.execute).not.toHaveBeenCalled();
  });
});

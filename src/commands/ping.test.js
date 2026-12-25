import { describe, it, expect, vi } from 'vitest';
const ping = require('./ping');

describe('ping command', () => {
  it('asks for the response and reads latency from the reply message', async () => {
    const interaction = {
      createdTimestamp: 1_000,
      client: { ws: { ping: 42.4 } },
      reply: vi.fn().mockResolvedValue({ resource: { message: { createdTimestamp: 1_120 } } }),
      editReply: vi.fn().mockResolvedValue(undefined),
    };

    await ping.execute(interaction);

    expect(interaction.reply).toHaveBeenCalledWith({ content: 'Pinging...', withResponse: true });
    expect(interaction.reply.mock.calls[0][0]).not.toHaveProperty('fetchReply');

    const edit = interaction.editReply.mock.calls[0][0];
    expect(edit.content).toBeNull();
    const fields = edit.embeds[0].toJSON().fields;
    expect(fields).toEqual([
      { name: 'Bot Latency', value: '120ms', inline: true },
      { name: 'API Latency', value: '42ms', inline: true },
    ]);
  });
});

import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { Events } from 'discord.js';
import { loadEvents } from './eventLoader.js';
import onThing from './__fixtures__/events/on-thing.js';
import onceThing from './__fixtures__/events/once-thing.js';

const fixtures = path.join(import.meta.dirname, '__fixtures__', 'events');

describe('loadEvents', () => {
  it('registers on/once handlers and skips invalid and failing files', async () => {
    const client = new EventEmitter();

    await loadEvents(client, fixtures);

    expect(client.eventNames().sort()).toEqual(['fixtureOnce', 'fixtureThing']);

    onThing.calls.length = 0;
    onceThing.calls.length = 0;

    client.emit('fixtureThing', 'a', 1);
    client.emit('fixtureThing', 'b', 2);
    client.emit('fixtureOnce', 'first');
    client.emit('fixtureOnce', 'second');

    expect(onThing.calls).toEqual([
      ['a', 1],
      ['b', 2],
    ]);
    expect(onceThing.calls).toEqual([['first']]);
  });

  it('does nothing when the directory does not exist', async () => {
    const client = new EventEmitter();
    await expect(loadEvents(client, path.join(fixtures, 'missing'))).resolves.toBeUndefined();
    expect(client.eventNames()).toEqual([]);
  });

  it('loads the real events directory by default', async () => {
    const client = new EventEmitter();

    await loadEvents(client);

    expect(client.eventNames().sort()).toEqual(
      [Events.ClientReady, Events.GuildCreate, Events.GuildDelete, Events.InteractionCreate].sort()
    );
    // ready.js is a once handler, the rest stay attached
    expect(client.listenerCount(Events.ClientReady)).toBe(1);
    expect(client.listenerCount(Events.InteractionCreate)).toBe(1);
  });
});

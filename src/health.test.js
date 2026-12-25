import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
const { db, redis } = require('@{{APP_NAME}}/commons');
const { createHealthApp } = require('./health');

function listen(app) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', (error) => (error ? reject(error) : resolve(server)));
  });
}

describe('bot health server', () => {
  let server;
  let base;
  let client;

  beforeEach(async () => {
    // No database or Redis in tests: replace the checks on the shared objects.
    db.healthCheck = vi.fn().mockResolvedValue(true);
    redis.healthCheck = vi.fn().mockResolvedValue(true);
    client = {
      isReady: vi.fn().mockReturnValue(true),
      guilds: { cache: { size: 3 } },
      user: { tag: 'bot#0001' },
    };
    server = await listen(createHealthApp(client));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterEach(() => new Promise((resolve) => server.close(resolve)));

  it('GET /live is always 200', async () => {
    const res = await fetch(`${base}/live`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'alive' });
  });

  it('GET /ready follows the Discord client', async () => {
    expect((await fetch(`${base}/ready`)).status).toBe(200);
    client.isReady.mockReturnValue(false);
    const res = await fetch(`${base}/ready`);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: 'not ready' });
  });

  it('GET /health is 200 when every dependency is up', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('healthy');
    expect(body.services).toEqual({ database: 'up', redis: 'up', discord: 'connected' });
    expect(body.discord).toEqual({ guilds: 3, user: 'bot#0001' });
  });

  it('GET /health is 503 when the database is down', async () => {
    db.healthCheck.mockResolvedValue(false);
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.status).toBe('unhealthy');
    expect(body.services.database).toBe('down');
  });

  it('unknown paths get the Express 404', async () => {
    expect((await fetch(`${base}/nope`)).status).toBe(404);
  });
});

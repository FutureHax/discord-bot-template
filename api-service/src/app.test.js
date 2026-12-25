import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
const { config, db, redis } = require('@{{APP_NAME}}/commons');
const { createApp } = require('./app');

const API_KEY = 'test-key';

function listen(app) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', (error) => (error ? reject(error) : resolve(server)));
  });
}

/** A Prisma stand-in: only the calls the routes make. */
function fakePrisma() {
  return {
    user: {
      findMany: vi.fn().mockResolvedValue([{ discordId: '1', username: 'ada' }]),
      count: vi.fn().mockResolvedValue(41),
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockImplementation(async ({ create }) => ({ id: 'u1', ...create })),
      update: vi.fn(),
      delete: vi.fn(),
    },
    server: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn(),
      update: vi.fn(),
    },
    serverSettings: { upsert: vi.fn() },
    commandUsage: {
      groupBy: vi.fn().mockResolvedValue([{ commandName: 'ping', _count: { commandName: 7 } }]),
    },
  };
}

describe('api-service app', () => {
  let server;
  let base;
  let prisma;
  const auth = { 'x-api-key': API_KEY };

  beforeEach(async () => {
    // No database or Redis in tests: replace them on the shared commons objects.
    config.api.key = API_KEY;
    prisma = fakePrisma();
    Object.defineProperty(db, 'prisma', { configurable: true, get: () => prisma });
    db.healthCheck = vi.fn().mockResolvedValue(true);
    redis.healthCheck = vi.fn().mockResolvedValue(true);
    redis.cache.get = vi.fn().mockResolvedValue(null);
    redis.cache.set = vi.fn().mockResolvedValue(undefined);

    server = await listen(createApp());
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterEach(() => new Promise((resolve) => server.close(resolve)));

  describe('probes', () => {
    it('GET /live', async () => {
      const res = await fetch(`${base}/live`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ status: 'alive' });
    });

    it('GET /ready is 503 when the database is down', async () => {
      expect((await fetch(`${base}/ready`)).status).toBe(200);
      db.healthCheck.mockResolvedValue(false);
      expect((await fetch(`${base}/ready`)).status).toBe(503);
    });

    it('GET /health reports each dependency', async () => {
      redis.healthCheck.mockResolvedValue(false);
      const res = await fetch(`${base}/health`);
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.status).toBe('unhealthy');
      expect(body.services).toEqual({ database: 'up', redis: 'down' });
    });
  });

  describe('auth and fallbacks', () => {
    it('rejects /api requests without a key', async () => {
      const res = await fetch(`${base}/api/users`);
      expect(res.status).toBe(401);
      expect((await res.json()).error.code).toBe('UNAUTHORIZED');
    });

    it('rejects /api requests with a wrong key', async () => {
      const res = await fetch(`${base}/api/users`, { headers: { 'x-api-key': 'nope' } });
      expect(res.status).toBe(403);
    });

    it('accepts a bearer token', async () => {
      const res = await fetch(`${base}/api/users`, { headers: { authorization: `Bearer ${API_KEY}` } });
      expect(res.status).toBe(200);
    });

    it('answers unknown paths with the JSON 404', async () => {
      const res = await fetch(`${base}/nope`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ success: false, error: { message: 'Not found', code: 'NOT_FOUND' } });
    });

    it('rate limits /api after 100 requests in the window, but not the probes', async () => {
      const codes = [];
      for (let i = 0; i < 101; i++) {
        codes.push((await fetch(`${base}/api/users`, { headers: auth })).status);
      }
      expect(codes.slice(0, 100).every((code) => code === 200)).toBe(true);
      expect(codes[100]).toBe(429);

      const limited = await fetch(`${base}/api/users`, { headers: auth });
      expect(await limited.json()).toEqual({
        success: false,
        error: { message: 'Too many requests', code: 'RATE_LIMITED' },
      });
      expect((await fetch(`${base}/live`)).status).toBe(200);
    });

    it('sends route errors to the error handler', async () => {
      prisma.user.findMany.mockRejectedValue(new Error('db exploded'));
      const res = await fetch(`${base}/api/users`, { headers: auth });
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.error.message).toBe('db exploded');
    });
  });

  describe('users', () => {
    it('GET /api/users paginates from the query string', async () => {
      const res = await fetch(`${base}/api/users?page=2&limit=10`, { headers: auth });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data).toEqual([{ discordId: '1', username: 'ada' }]);
      expect(body.pagination).toEqual({ page: 2, limit: 10, total: 41, pages: 5 });
      expect(prisma.user.findMany).toHaveBeenCalledWith({ skip: 10, take: 10, orderBy: { createdAt: 'desc' } });
    });

    it('GET /api/users/:discordId is 404 for an unknown user', async () => {
      const res = await fetch(`${base}/api/users/123`, { headers: auth });
      expect(res.status).toBe(404);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { discordId: '123' }, include: { servers: true } });
    });

    it('POST /api/users creates a user from a JSON body', async () => {
      const res = await fetch(`${base}/api/users`, {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ discordId: '9', username: 'grace' }),
      });
      expect(res.status).toBe(201);
      expect((await res.json()).data).toMatchObject({ discordId: '9', username: 'grace' });
    });

    it('POST /api/users without a body is a 400, not a crash', async () => {
      // Express 5 leaves req.body undefined when no body was parsed.
      const res = await fetch(`${base}/api/users`, { method: 'POST', headers: auth });
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
    });

    it('DELETE /api/users/:discordId maps Prisma P2025 to 404', async () => {
      prisma.user.delete.mockRejectedValue(Object.assign(new Error('missing'), { code: 'P2025' }));
      const res = await fetch(`${base}/api/users/5`, { method: 'DELETE', headers: auth });
      expect(res.status).toBe(404);
    });
  });

  describe('servers', () => {
    it('GET /api/servers filters on ?active', async () => {
      const res = await fetch(`${base}/api/servers?active=true`, { headers: auth });
      expect(res.status).toBe(200);
      expect(prisma.server.findMany.mock.calls[0][0].where).toEqual({ isActive: true });
    });

    it('POST /api/servers without a body is a 400', async () => {
      const res = await fetch(`${base}/api/servers`, { method: 'POST', headers: auth });
      expect(res.status).toBe(400);
    });

    it('PUT /api/servers/:discordId/settings is 404 for an unknown server', async () => {
      const res = await fetch(`${base}/api/servers/77/settings`, {
        method: 'PUT',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ prefix: '?' }),
      });
      expect(res.status).toBe(404);
      expect(prisma.serverSettings.upsert).not.toHaveBeenCalled();
    });
  });

  describe('stats', () => {
    it('GET /api/stats computes and caches the overview', async () => {
      prisma.user.count.mockResolvedValue(12);
      prisma.server.count.mockResolvedValueOnce(5).mockResolvedValueOnce(3);
      const res = await fetch(`${base}/api/stats`, { headers: auth });
      const body = await res.json();
      expect(res.status).toBe(200);
      expect(body.cached).toBe(false);
      expect(body.data).toMatchObject({ users: 12, servers: { total: 5, active: 3, inactive: 2 } });
      expect(redis.cache.set).toHaveBeenCalledWith('stats:overview', expect.any(Object), 300);
    });

    it('GET /api/stats serves the cached overview', async () => {
      redis.cache.get.mockResolvedValue({ users: 1 });
      const body = await (await fetch(`${base}/api/stats`, { headers: auth })).json();
      expect(body).toEqual({ success: true, data: { users: 1 }, cached: true });
      expect(prisma.user.count).not.toHaveBeenCalled();
    });

    it('GET /api/stats/commands shapes the grouped rows', async () => {
      const body = await (await fetch(`${base}/api/stats/commands?days=3`, { headers: auth })).json();
      expect(body.data).toEqual({ period: '3 days', commands: [{ command: 'ping', uses: 7 }] });
    });

    it('GET /api/stats/servers/top passes the limit', async () => {
      await fetch(`${base}/api/stats/servers/top?limit=4`, { headers: auth });
      expect(prisma.server.findMany.mock.calls[0][0].take).toBe(4);
    });
  });
});

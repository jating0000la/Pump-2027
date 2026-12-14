import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.ts';

const app = createApp();

describe('GET /api/health', () => {
  it('reports liveness with a request id', async () => {
    const response = await request(app).get('/api/health').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'pump-api',
    });
    expect(response.headers['x-request-id']).toBeTruthy();
  });
});

describe('protected API routes', () => {
  it('requires authentication before reading records', async () => {
    const response = await request(app).get('/api/nozzle-entries').expect(401);

    expect(response.body).toMatchObject({
      error: { code: 'UNAUTHENTICATED' },
    });
  });
});

describe('request validation', () => {
  it('rejects cross-site writes before touching the database', async () => {
    const response = await request(app).post('/api/tanks').send({ title: '' }).expect(403);

    expect(response.body).toMatchObject({
      error: { code: 'ORIGIN_FORBIDDEN' },
    });
  });
});

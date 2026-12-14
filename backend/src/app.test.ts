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

describe('unknown API routes', () => {
  it('returns a JSON 404 response', async () => {
    const response = await request(app).get('/api/does-not-exist').expect(404);

    expect(response.body).toMatchObject({
      error: { code: 'NOT_FOUND' },
    });
  });
});

describe('request validation', () => {
  it('rejects an invalid task body before touching the database', async () => {
    const response = await request(app).post('/api/tasks').send({ title: '' }).expect(400);

    expect(response.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
  });
});

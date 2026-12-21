import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { rateLimit } from './rate-limit';

describe('limite de débit', () => {
  it('refuse au-delà du plafond, puis laisse repasser une minute plus tard', async () => {
    let time = 0;
    const app = express();
    app.post('/x', rateLimit(2, () => time), (_req, res) => void res.send('ok'));

    await request(app).post('/x').expect(200);
    await request(app).post('/x').expect(200);
    const refused = await request(app).post('/x').expect(429);
    expect(refused.headers['retry-after']).toBe('60');
    expect(refused.body.success).toBe(false);

    time = 30_000;
    expect((await request(app).post('/x').expect(429)).headers['retry-after']).toBe('30');
    time = 60_001;
    await request(app).post('/x').expect(200);
  });
});

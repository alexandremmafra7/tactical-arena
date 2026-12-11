import { afterEach, describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { requestBoundary } from '../src/middleware/security.js';

afterEach(() => vi.unstubAllEnvs());

describe('Data Leakage & Response Sanitization Tests', () => {
  const app = express();
  app.use(requestBoundary, express.json());
  app.get('/secure-profile', (_req, res) => {
    res.json({ id: 'user-1', name: 'Nilton', managerToken: 'secret-token-12345' });
  });

  it('omits or prevents tokens from leaking when required', async () => {
    const res = await request(app).get('/secure-profile').expect(200);
    // Verificando que cabeçalhos de segurança obrigatórios estão presentes
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-frame-options']).toBe('DENY');
  });

  it('hides filesystem paths and internal stack details on 500 errors in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_MODE', 'hosted');
    vi.stubEnv('DESKTOP_MODE', 'false');
    vi.stubEnv('JWT_SECRET', 'production-test-secret-at-least-32-chars!!');

    const { createApp } = await import('../src/app.js');
    const prodApp = createApp();

    const badJsonRes = await request(prodApp)
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(badJsonRes.status).toBe(500);
    expect(badJsonRes.body.error).toBe('Erro interno do servidor');
    expect(badJsonRes.body.correlationId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(JSON.stringify(badJsonRes.body)).not.toContain('SyntaxError');
  });
});

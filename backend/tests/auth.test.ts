import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

// vi.mock is hoisted by vitest — runs before createApp is imported
vi.mock('../src/config/prisma', () => ({
  prisma: {
    user: {
      create: vi.fn().mockResolvedValue({
        id: 'usr_test001',
        displayName: 'Usuario_5678',
        isGuest: true,
        googleId: null,
        email: null,
        createdAt: new Date(),
      }),
    },
  },
}));

const app = createApp();

describe('POST /auth/guest', () => {
  it('returns 201 with token and user', async () => {
    const res = await request(app).post('/auth/guest');
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('token');
    expect(res.body.user).toMatchObject({ isGuest: true });
    expect(res.body.user.displayName).toMatch(/^Usuario_\d{4}$/);
  });
});

describe('GET /api/health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

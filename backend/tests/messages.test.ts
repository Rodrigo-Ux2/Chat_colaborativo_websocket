import { describe, it } from 'vitest';

describe('GET /api/rooms/:id/messages', () => {
  it.todo('returns 50 most recent messages by default');
  it.todo('respects ?before= cursor for pagination');
  it.todo('respects ?limit= cap at 100');
  it.todo('returns 403 for guest accessing a private room');
  it.todo('returns 404 for unknown room id');
  it.todo('returns 401 without Authorization header');
});

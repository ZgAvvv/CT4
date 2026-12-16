import { Hono } from 'hono';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import {
  authMiddleware,
  optionalAuthMiddleware,
  requireRole,
  requireOrganization,
  type AuthVariables,
} from '../middleware/auth.js';

// Mock @ct4/db module using vi.hoisted to avoid hoisting issues
const { mockPrismaUser, mockPrismaUserOrganization } = vi.hoisted(() => ({
  mockPrismaUser: {
    findUnique: vi.fn(),
  },
  mockPrismaUserOrganization: {
    findFirst: vi.fn(),
  },
}));

vi.mock('@ct4/db', () => ({
  prisma: {
    user: mockPrismaUser,
    userOrganization: mockPrismaUserOrganization,
    $disconnect: vi.fn().mockResolvedValue(undefined),
  },
}));

// Mock @ct4/shared/auth
vi.mock('@ct4/shared/auth', () => ({
  verifyToken: vi.fn().mockImplementation((token: string) => {
    if (token.startsWith('access_')) {
      const userId = token.replace('access_', '');
      return Promise.resolve({ userId, email: 'test@example.com', role: 'USER', type: 'access' });
    }
    return Promise.resolve(null);
  }),
}));

const app = new Hono<{ Variables: AuthVariables }>().basePath('/api');

app.get('/protected', authMiddleware, (c) => {
  const user = c.get('user');
  return c.json({ success: true, data: { userId: user.id, email: user.email } });
});

app.get('/optional', optionalAuthMiddleware, (c) => {
  const user = c.get('user') as unknown as { id: string } | undefined;
  return c.json({ success: true, data: { userId: user?.id ?? null } });
});

// Injekt user giả vào context, không qua authMiddleware, để test requireRole / requireOrganization độc lập
app.use('/role/*', async (c, next) => {
  const role = c.req.header('x-test-role');
  if (role) {
    c.set('user', {
      userId: 'u1',
      id: 'u1',
      email: 't@example.com',
      role,
      organizationId: 'org-1',
    } as AuthVariables['user']);
  }
  await next();
});
app.get('/role/admin-only', requireRole('ADMIN'), (c) =>
  c.json({ success: true, data: { ok: true } })
);

app.use('/org/*', async (c, next) => {
  const userHeader = c.req.header('x-test-role');
  if (userHeader) {
    c.set('user', {
      userId: 'u1',
      id: 'u1',
      email: 't@example.com',
      role: userHeader,
      organizationId: 'org-1',
    } as AuthVariables['user']);
  }
  await next();
});
app.get('/org/mine', requireOrganization, (c) => {
  const user = c.get('user');
  return c.json({ success: true, data: { organizationId: user.organizationId ?? null } });
});

const executeRoute = async (path: string, init: RequestInit = {}) => {
  const req = new Request(`http://localhost/api${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...init.headers,
    },
    ...init,
  });
  const res = await app.fetch(req);
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
};

describe('Auth Middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('authMiddleware', () => {
    it('passes valid token and sets user', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce(
        Promise.resolve({
          id: 'user-123',
          email: 'test@example.com',
          role: 'USER',
          isEmailVerified: true,
        })
      );

      const { status, body } = await executeRoute('/protected', {
        headers: { Authorization: 'Bearer access_user-123' },
      });

      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['userId']).toBe('user-123');
    });

    it('returns 401 without Authorization header', async () => {
      const { status } = await executeRoute('/protected');
      expect(status).toBe(401);
    });

    it('returns 401 for non-Bearer header', async () => {
      const { status } = await executeRoute('/protected', {
        headers: { Authorization: 'Basic abc' },
      });
      expect(status).toBe(401);
    });

    it('returns 401 for invalid token', async () => {
      const { status } = await executeRoute('/protected', {
        headers: { Authorization: 'Bearer invalid-token' },
      });
      expect(status).toBe(401);
    });

    it('returns 404 when user no longer exists', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce(null);

      const { status } = await executeRoute('/protected', {
        headers: { Authorization: 'Bearer access_ghost' },
      });

      expect(status).toBe(404);
    });
  });

  describe('optionalAuthMiddleware', () => {
    it('passes through without token', async () => {
      const { status, body } = await executeRoute('/optional');
      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['userId']).toBeNull();
    });

    it('sets user when token is valid', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce(
        Promise.resolve({
          id: 'user-9',
          email: 'test@example.com',
          role: 'USER',
          isEmailVerified: true,
        })
      );

      const { status, body } = await executeRoute('/optional', {
        headers: { Authorization: 'Bearer access_user-9' },
      });

      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['userId']).toBe('user-9');
    });

    it('ignores invalid token but still passes through', async () => {
      const { status, body } = await executeRoute('/optional', {
        headers: { Authorization: 'Bearer garbage' },
      });

      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['userId']).toBeNull();
    });

    it('passes through when user no longer exists', async () => {
      mockPrismaUser.findUnique.mockResolvedValueOnce(null);

      const { status, body } = await executeRoute('/optional', {
        headers: { Authorization: 'Bearer access_ghost' },
      });

      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['userId']).toBeNull();
    });
  });

  describe('requireRole', () => {
    it('allows matching role', async () => {
      const { status } = await executeRoute('/role/admin-only', {
        headers: { 'x-test-role': 'ADMIN' },
      });
      expect(status).toBe(200);
    });

    it('returns 403 for wrong role', async () => {
      const { status } = await executeRoute('/role/admin-only', {
        headers: { 'x-test-role': 'USER' },
      });
      expect(status).toBe(403);
    });

    it('returns 401 when no user in context', async () => {
      const { status } = await executeRoute('/role/admin-only');
      expect(status).toBe(401);
    });
  });

  describe('requireOrganization', () => {
    it('returns 401 when no user in context', async () => {
      const { status } = await executeRoute('/org/mine');
      expect(status).toBe(401);
    });

    it('returns 403 when user has no organization membership', async () => {
      mockPrismaUserOrganization.findFirst.mockResolvedValueOnce(null);

      const { status } = await executeRoute('/org/mine', {
        headers: { 'x-test-role': 'USER' },
      });

      expect(status).toBe(403);
    });

    it('attaches organizationId and passes when member', async () => {
      mockPrismaUserOrganization.findFirst.mockResolvedValueOnce(
        Promise.resolve({
          userId: 'u1',
          organizationId: 'org-99',
        })
      );

      const { status, body } = await executeRoute('/org/mine', {
        headers: { 'x-test-role': 'USER' },
      });

      expect(status).toBe(200);
      expect((body['data'] as Record<string, unknown>)['organizationId']).toBe('org-99');
    });
  });
});

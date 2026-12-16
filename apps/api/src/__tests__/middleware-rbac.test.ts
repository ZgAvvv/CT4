import { Hono } from 'hono';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import {
  requirePermission,
  requireOrganizationRole,
  ORG_ROLES,
  type RBACVariables,
} from '../middleware/rbac.js';

// Mock @ct4/db module using vi.hoisted to avoid hoisting issues
const { mockPrismaUserOrganization } = vi.hoisted(() => ({
  mockPrismaUserOrganization: {
    findUnique: vi.fn(),
  },
}));

vi.mock('@ct4/db', () => ({
  prisma: {
    userOrganization: mockPrismaUserOrganization,
    $disconnect: vi.fn().mockResolvedValue(undefined),
  },
}));

const app = new Hono<{ Variables: RBACVariables }>().basePath('/api');

// Injector: set user vào context từ headers để test middleware độc lập
app.use('*', async (c, next) => {
  const role = c.req.header('x-test-role');
  const orgId = c.req.header('x-test-org');
  if (role) {
    c.set('user', {
      id: 'u1',
      email: 't@example.com',
      role,
      userId: 'u1',
      ...(orgId ? { organizationId: orgId } : {}),
    } as RBACVariables['user']);
  } else if (orgId) {
    c.set('user', {
      id: 'u1',
      email: 't@example.com',
      role: 'USER',
      userId: 'u1',
      organizationId: orgId,
    } as RBACVariables['user']);
  }
  await next();
});

app.get('/perm/user-read', requirePermission('user:read'), (c) =>
  c.json({ success: true, data: { ok: true } })
);
app.get('/perm/team-delete', requirePermission('team:delete'), (c) =>
  c.json({ success: true, data: { ok: true } })
);
app.get('/perm/self', requirePermission('user:read:self'), (c) =>
  c.json({ success: true, data: { ok: true } })
);
app.get('/org-role/admin', requireOrganizationRole(ORG_ROLES.ADMIN, ORG_ROLES.OWNER), (c) =>
  c.json({ success: true, data: { ok: true } })
);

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

describe('RBAC Middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('ORG_ROLES', () => {
    it('exposes expected role constants', () => {
      expect(ORG_ROLES).toEqual({
        OWNER: 'OWNER',
        ADMIN: 'ADMIN',
        MEMBER: 'MEMBER',
        VIEWER: 'VIEWER',
      });
    });
  });

  describe('requirePermission', () => {
    it('allows ADMIN via wildcard', async () => {
      const { status } = await executeRoute('/perm/user-read', {
        headers: { 'x-test-role': 'ADMIN' },
      });
      expect(status).toBe(200);
    });

    it('allows MODERATOR with granted permission', async () => {
      const { status } = await executeRoute('/perm/user-read', {
        headers: { 'x-test-role': 'MODERATOR' },
      });
      expect(status).toBe(200);

      const del = await executeRoute('/perm/team-delete', {
        headers: { 'x-test-role': 'MODERATOR' },
      });
      expect(del.status).toBe(200);
    });

    it('denies USER without granted permission', async () => {
      const { status, body } = await executeRoute('/perm/user-read', {
        headers: { 'x-test-role': 'USER' },
      });

      expect(status).toBe(403);
      expect((body['error'] as Record<string, unknown>)['code']).toBe('AUTHORIZATION_FAILED');
    });

    it('denies unknown role', async () => {
      const { status } = await executeRoute('/perm/user-read', {
        headers: { 'x-test-role': 'SUPERUSER' },
      });
      expect(status).toBe(403);
    });

    it('allows :self permission for any authenticated role', async () => {
      const { status } = await executeRoute('/perm/self', {
        headers: { 'x-test-role': 'USER' },
      });
      expect(status).toBe(200);
    });

    it('handles :self permission with self-role check', async () => {
      // Test the specific code path at lines 51-55
      const { status } = await executeRoute('/perm/self', {
        headers: { 'x-test-role': 'USER' },
      });
      expect(status).toBe(200);
    });

    it('returns 401 when no user in context', async () => {
      const { status } = await executeRoute('/perm/user-read');
      expect(status).toBe(401);
    });
  });

  describe('requireOrganizationRole', () => {
    it('returns 403 when no user in context', async () => {
      const { status } = await executeRoute('/org-role/admin');
      expect(status).toBe(403);
    });

    it('returns 403 when user has no organizationId', async () => {
      const { status } = await executeRoute('/org-role/admin', {
        headers: { 'x-test-role': 'USER' },
      });
      expect(status).toBe(403);
    });

    it('allows matching organization role', async () => {
      mockPrismaUserOrganization.findUnique.mockResolvedValueOnce({ role: 'OWNER' });

      const { status } = await executeRoute('/org-role/admin', {
        headers: { 'x-test-role': 'USER', 'x-test-org': 'org-1' },
      });

      expect(status).toBe(200);
    });

    it('returns 403 when membership role is not allowed', async () => {
      mockPrismaUserOrganization.findUnique.mockResolvedValueOnce({ role: 'MEMBER' });

      const { status } = await executeRoute('/org-role/admin', {
        headers: { 'x-test-role': 'USER', 'x-test-org': 'org-1' },
      });

      expect(status).toBe(403);
    });

    it('returns 403 when membership not found', async () => {
      mockPrismaUserOrganization.findUnique.mockResolvedValueOnce(null);

      const { status } = await executeRoute('/org-role/admin', {
        headers: { 'x-test-role': 'USER', 'x-test-org': 'org-1' },
      });

      expect(status).toBe(403);
    });

    it('defaults missing membership role to MEMBER', async () => {
      mockPrismaUserOrganization.findUnique.mockResolvedValueOnce({ role: null });

      const { status } = await executeRoute('/org-role/admin', {
        headers: { 'x-test-role': 'USER', 'x-test-org': 'org-1' },
      });

      expect(status).toBe(403);
    });
  });
});

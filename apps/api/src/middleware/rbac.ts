import type { Context } from 'hono';

import { prisma } from '@ct4/db';
import { createErrorResponse, HTTP_STATUS, ERROR_CODES } from '@ct4/shared';

export interface RBACVariables {
  user: {
    id: string;
    email: string;
    role: string;
    organizationId?: string;
  };
}

export const requirePermission = (permission: string) => {
  return async (c: Context<{ Variables: RBACVariables }>, next: () => Promise<void>) => {
    const user = c.get('user');

    if (!user) {
      return c.json(
        createErrorResponse('Authentication required', ERROR_CODES.AUTHENTICATION_REQUIRED),
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    // Check role-based permissions
    const rolePermissions: Record<string, string[]> = {
      ADMIN: ['*'], // Admin has all permissions
      MODERATOR: [
        'user:read',
        'user:update',
        'organization:read',
        'organization:update',
        'team:read',
        'team:create',
        'team:update',
        'team:delete',
      ],
      USER: ['user:read:self', 'user:update:self', 'organization:read:self', 'team:read:self'],
    };

    const permissions = rolePermissions[user.role] ?? [];

    // Admin has all permissions
    if (permissions.includes('*') || permissions.includes(permission)) {
      await next();
      return;
    }

    // Check for self-permissions
    if (permission.endsWith(':self')) {
      // For self permissions, we'll handle in the route handler
      await next();
      return;
    }

    return c.json(
      createErrorResponse('Insufficient permissions', ERROR_CODES.AUTHORIZATION_FAILED),
      HTTP_STATUS.FORBIDDEN
    );
  };
};

export const requireOrganizationRole = (...roles: string[]) => {
  return async (c: Context<{ Variables: RBACVariables }>, next: () => Promise<void>) => {
    const user = c.get('user');

    if (!user?.organizationId) {
      return c.json(
        createErrorResponse('Organization context required', ERROR_CODES.AUTHORIZATION_FAILED),
        HTTP_STATUS.FORBIDDEN
      );
    }

    const membership = await prisma.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId: user.id,
          organizationId: user.organizationId,
        },
      },
    });

    if (!membership || !roles.includes(membership.role || 'MEMBER')) {
      return c.json(
        createErrorResponse(
          'Insufficient organization permissions',
          ERROR_CODES.AUTHORIZATION_FAILED
        ),
        HTTP_STATUS.FORBIDDEN
      );
    }

    await next();
  };
};

// Add role field to UserOrganization model in Prisma schema
// This is a placeholder - the actual implementation needs the role field in the schema
export const ORG_ROLES = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
  VIEWER: 'VIEWER',
} as const;

export type OrgRole = (typeof ORG_ROLES)[keyof typeof ORG_ROLES];

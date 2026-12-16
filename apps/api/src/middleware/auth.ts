import type { Context } from 'hono';

import { prisma } from '@ct4/db';
import { createErrorResponse, HTTP_STATUS, ERROR_CODES } from '@ct4/shared';
import { verifyToken, type JWTPayload } from '@ct4/shared/auth';

export interface AuthVariables {
  user: JWTPayload & { id: string };
}

export const authMiddleware = async (
  c: Context<{ Variables: AuthVariables }>,
  next: () => Promise<void>
) => {
  const authHeader = c.req.header('authorization');

  if (!authHeader?.startsWith('Bearer ')) {
    return c.json(
      createErrorResponse('No token provided', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  const token = authHeader.slice(7);
  const payload = await verifyToken(token);

  if (!payload) {
    return c.json(
      createErrorResponse('Invalid or expired token', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  // Verify user still exists
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, email: true, role: true, isEmailVerified: true },
  });

  if (!user) {
    return c.json(
      createErrorResponse('User not found', ERROR_CODES.RESOURCE_NOT_FOUND),
      HTTP_STATUS.NOT_FOUND
    );
  }

  c.set('user', { ...payload, id: user.id });
  await next();
};

export const optionalAuthMiddleware = async (
  c: Context<{ Variables: AuthVariables }>,
  next: () => Promise<void>
) => {
  const authHeader = c.req.header('authorization');

  if (!authHeader?.startsWith('Bearer ')) {
    return await next();
  }

  const token = authHeader.slice(7);
  const payload = await verifyToken(token);

  if (payload) {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, role: true, isEmailVerified: true },
    });

    if (user) {
      c.set('user', { ...payload, id: user.id });
    }
  }

  await next();
};

export const requireRole = (...roles: string[]) => {
  return async (c: Context<{ Variables: AuthVariables }>, next: () => Promise<void>) => {
    const user = c.get('user');

    if (!user) {
      return c.json(
        createErrorResponse('Authentication required', ERROR_CODES.AUTHENTICATION_REQUIRED),
        HTTP_STATUS.UNAUTHORIZED
      );
    }

    if (!roles.includes(user.role)) {
      return c.json(
        createErrorResponse('Insufficient permissions', ERROR_CODES.AUTHORIZATION_FAILED),
        HTTP_STATUS.FORBIDDEN
      );
    }

    await next();
  };
};

export const requireOrganization = async (
  c: Context<{ Variables: AuthVariables }>,
  next: () => Promise<void>
) => {
  const user = c.get('user');

  if (!user) {
    return c.json(
      createErrorResponse('Authentication required', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  // Check if user belongs to an organization
  const orgMembership = await prisma.userOrganization.findFirst({
    where: { userId: user.id },
    include: { organization: true },
  });

  if (!orgMembership) {
    return c.json(
      createErrorResponse('Organization required', ERROR_CODES.AUTHORIZATION_FAILED),
      HTTP_STATUS.FORBIDDEN
    );
  }

  // Add organization to user context
  c.set('user', { ...user, organizationId: orgMembership.organizationId });
  await next();
};

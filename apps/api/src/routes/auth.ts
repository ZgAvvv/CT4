import { Hono } from 'hono';
import { z } from 'zod';

import { prisma } from '@ct4/db';
import { createSuccessResponse, createErrorResponse, HTTP_STATUS, ERROR_CODES } from '@ct4/shared';
import {
  hashPassword,
  comparePassword,
  generateTokenPair,
  verifyToken,
  type JWTPayload,
} from '@ct4/shared/auth';

export const authRoutes = new Hono();

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(100).optional(),
  password: z.string().min(8).max(128),
  organizationName: z.string().min(1).max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

// Register new user
authRoutes.post('/register', async (c) => {
  const body = await c.req.json<z.infer<typeof registerSchema>>();
  const result = registerSchema.safeParse(body);

  if (!result.success) {
    return c.json(
      createErrorResponse('Invalid input', ERROR_CODES.VALIDATION_ERROR, result.error.flatten()),
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const { email, name, password, organizationName } = result.data;

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    return c.json(
      createErrorResponse('Email already registered', ERROR_CODES.RESOURCE_CONFLICT),
      HTTP_STATUS.CONFLICT
    );
  }

  // Hash password
  const passwordHash = await hashPassword(password);

  // Create user and optionally organization
  const user = await prisma.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        email,
        name,
        passwordHash,
        isEmailVerified: false,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isEmailVerified: true,
        createdAt: true,
      },
    });

    // If organization name provided, create organization and link user
    if (organizationName) {
      const slug = organizationName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

      const org = await tx.organization.create({
        data: {
          name: organizationName,
          slug,
        },
      });

      await tx.userOrganization.create({
        data: {
          userId: newUser.id,
          organizationId: org.id,
        },
      });
    }

    return newUser;
  });

  // Generate tokens
  const tokenPayload: JWTPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
  };

  const { accessToken, refreshToken } = await generateTokenPair(tokenPayload);

  // Store refresh token in database
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  await prisma.session.create({
    data: {
      userId: user.id,
      token: refreshToken,
      expiresAt,
    },
  });

  return c.json(
    createSuccessResponse({
      user,
      accessToken,
      refreshToken,
    }),
    HTTP_STATUS.CREATED
  );
});

// Login
authRoutes.post('/login', async (c) => {
  const body = await c.req.json<z.infer<typeof loginSchema>>();
  const result = loginSchema.safeParse(body);

  if (!result.success) {
    return c.json(
      createErrorResponse('Invalid input', ERROR_CODES.VALIDATION_ERROR, result.error.flatten()),
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const { email, password } = result.data;

  // Find user
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    return c.json(
      createErrorResponse('Invalid credentials', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  // Verify password
  const isValid = await comparePassword(password, user.passwordHash);
  if (!isValid) {
    return c.json(
      createErrorResponse('Invalid credentials', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  // Update last login info
  const ip = c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip') ?? 'unknown';
  const userAgent = c.req.header('user-agent') ?? 'unknown';

  await prisma.user.update({
    where: { id: user.id },
    data: {
      lastLoginAt: new Date(),
      loginIp: ip,
      loginUserAgent: userAgent,
      isEmailVerified: true,
    },
  });

  // Generate tokens
  const tokenPayload: JWTPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
  };

  const { accessToken, refreshToken } = await generateTokenPair(tokenPayload);

  // Store refresh token in database
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  await prisma.session.create({
    data: {
      userId: user.id,
      token: refreshToken,
      expiresAt,
      ipAddress: ip,
      userAgent: userAgent,
    },
  });

  const { passwordHash: _, ...userWithoutPassword } = user;

  return c.json(
    createSuccessResponse({
      user: userWithoutPassword,
      accessToken,
      refreshToken,
    })
  );
});

// Refresh access token
authRoutes.post('/refresh', async (c) => {
  const body = await c.req.json<z.infer<typeof refreshSchema>>();
  const result = refreshSchema.safeParse(body);

  if (!result.success) {
    return c.json(
      createErrorResponse('Invalid input', ERROR_CODES.VALIDATION_ERROR, result.error.flatten()),
      HTTP_STATUS.BAD_REQUEST
    );
  }

  const { refreshToken } = result.data;

  // Verify refresh token
  const payload = await verifyToken(refreshToken);
  if (payload === null || payload.type !== 'refresh') {
    return c.json(
      createErrorResponse('Invalid refresh token', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  // Check if session exists and is valid
  const session = await prisma.session.findUnique({
    where: { token: refreshToken },
  });

  if (!session || session.expiresAt < new Date()) {
    return c.json(
      createErrorResponse('Session expired', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  // Check if user still exists
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
  });

  if (!user) {
    return c.json(
      createErrorResponse('User not found', ERROR_CODES.RESOURCE_NOT_FOUND),
      HTTP_STATUS.NOT_FOUND
    );
  }

  // Generate new token pair
  const newTokenPayload: JWTPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
  };

  const { accessToken, refreshToken: newRefreshToken } = await generateTokenPair(newTokenPayload);

  // Update session with new refresh token
  const newExpiresAt = new Date();
  newExpiresAt.setDate(newExpiresAt.getDate() + 7);

  await prisma.session.update({
    where: { id: session.id },
    data: {
      token: newRefreshToken,
      expiresAt: newExpiresAt,
    },
  });

  return c.json(
    createSuccessResponse({
      accessToken,
      refreshToken: newRefreshToken,
    })
  );
});

// Logout
authRoutes.post('/logout', async (c) => {
  const authHeader = c.req.header('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return c.json(
      createErrorResponse('No token provided', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  const token = authHeader.slice(7);
  const payload = await verifyToken(token);

  if (payload) {
    // Delete all sessions for this user (or just the current one)
    await prisma.session.deleteMany({
      where: { userId: payload.userId },
    });
  }

  return c.json(createSuccessResponse({ message: 'Logged out successfully' }));
});

// Get current user profile
authRoutes.get('/me', async (c) => {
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
      createErrorResponse('Invalid token', ERROR_CODES.AUTHENTICATION_REQUIRED),
      HTTP_STATUS.UNAUTHORIZED
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isEmailVerified: true,
      avatarUrl: true,
      createdAt: true,
      lastLoginAt: true,
      organizations: {
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    return c.json(
      createErrorResponse('User not found', ERROR_CODES.RESOURCE_NOT_FOUND),
      HTTP_STATUS.NOT_FOUND
    );
  }

  return c.json(createSuccessResponse(user));
});

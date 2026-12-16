# Plan: SaaS Boilerplate Production-Ready (CT4)

**Source**: CT4 monorepo tại C:\Users\PC\OneDrive\Desktop\ZgAv\CT4
**Scope**: Chuyển dự án thành SaaS boilerplate có thể bán được (multi-tenant, auth full, billing Stripe, admin dashboard, landing page, CI/CD, monitoring)
**Complexity**: LARGE - ~80-120 hours
**Selected Milestone**: Phase 1 - Foundation & Auth Core

## Summary
Biến CT4 từ monorepo cơ bản thành SaaS sản phẩm sẵn bán với: Auth JWT + password hash thực tế, RBAC (USER/ADMIN/MODERATOR), multi-tenant support, tích hợp Stripe billing, admin dashboard, landing page chuyên nghiệp, CI/CD tự động, monitoring Sentry, và Docker deployment. Hai agent Codex (backend) + Claude (frontend) phát triển song song với review chéo qua PR.

## Patterns to Mirror (from existing codebase)

| Category | Source | Pattern |
|---|---|---|
| Error handling | `apps/api/src/app.ts:15-27` | Custom ErrorResponse với code/message, onError handler toàn cục |
| Schema validation | `apps/api/src/routes/users.ts:8-12` | Zod schema parse + safeParse, destructure password out |
| DB Prisma schema | `packages/db/prisma/schema.prisma:1-74` | User model với soft-delete, Session/Account cho OAuth, Role enum |
| Constants & errors | `packages/shared/src/constants.ts` | HTTP_STATUS, ERROR_CODES, PAGINATION enum exports |
| API responses | `apps/api/src/routes/users.ts:18,29,49` | `createSuccessResponse(data)` / `createErrorResponse(msg, code, details)` |
| Frontend structure | `apps/web/src/app/page.tsx` | Next.js 15 App Router, dùng `@ct4/shared/constants` (APP_NAME) |
| UI Tailwind | `apps/web/src/app/globals.css` | Tailwind 3.4, pre-configured trong monorepo |
| Package exports | `packages/shared/src/index.ts` | Main/index.ts exports constants/utils/types/errors |

## Files to Change (Phase 1: Foundation & Auth Core)

### Backend (Codex agent)

| File | Action | Why |
|---|---|---|
| `apps/api/src/index.ts` | CREATE | Entry point Express/Hono với middleware global (cors, logger, helmet, rate-limit, bodyParser) |
| `apps/api/src/middleware/auth.ts` | CREATE | JWT verify middleware, attached `c.user` cho routes |
| `apps/api/src/middleware/rate-limit.ts` | CREATE | Rate limiting per IP/user (100req/15min mặc định) |
| `apps/api/src/services/auth.service.ts` | CREATE | Register/login logic: hash password (bcrypt), tạo JWT, generate tokens |
| `apps/api/src/routes/auth.routes.ts` | CREATE | POST /auth/register, POST /auth/login, POST /auth/refresh |
| `apps/api/src/routes/users.routes.ts` | UPDATE | Bảo vệ routes hiện có bằng middleware auth + RBAC |
| `packages/db/prisma/schema.prisma` | UPDATE | Thêm fields: `isEmailVerified`, `lastLoginAt`, `loginIp`, `loginUserAgent`; add `Organization` model |
| `packages/shared/src/utils.ts` | UPDATE | Thêm `hashPassword`, `comparePassword`, `generateJWT`, `decodeJWT` helpers |
| `packages/shared/src/types.ts` | UPDATE | Thêm types: `JWTPayload`, `AuthUser`, `UserFilters`, `AuthRoute` |
| `packages/shared/src/errors.ts` | UPDATE | Thêm errors cụ thể: `AUTH_ERRORS`, `VALIDATION_ERRORS`, `RBAC_ERRORS` |
| `packages/config/tsconfig.json` | UPDATE | Thêm `@types/bcryptjs`, `@types/jsonwebtoken` devDeps nếu cần |
| `turbo.json` (tạo mới) | CREATE | Cache strategy, task pipeline ordering |

### Frontend (Claude agent)

| File | Action | Why |
|---|---|---|
| `apps/web/src/app/layout.tsx` | UPDATE | Thêm meta tags, favicon, font import, Provider cho auth context |
| `apps/web/src/app/loading.tsx` | CREATE | Skeleton loader cho auth pages |
| `apps/web/src/app/globals.css` | UPDATE | Thêm CSS cho auth forms, modals, notification styles |
| `apps/web/src/components/auth/*` | CREATE | LoginForm, RegisterForm, ForgotPasswordForm, ResetPasswordForm |
| `apps/web/src/components/landing/` | CREATE | Hero section, features grid, social proof, CTA |
| `apps/web/src/components/dashboard/` | CREATE | Sidebar nav, topbar, content layout (scaffold) |
| `apps/web/src/contexts/AuthContext.tsx` | CREATE | React context cho user session, token refresh, auto logout |
| `apps/web/src/hooks/useAuth.tsx` | CREATE | Hook dùng cho protected routes, redirect login |
| `apps/web/src/hooks/useToast.tsx` | CREATE | Toast notification helper |
| `packages/ui/src/index.ts` | UPDATE | Export components dùng chung cho dashboard (Button, Table, Card, etc) |
| `turbo.json` (tạo mới) | CREATE | Cache strategy, task pipeline ordering |

## Tasks

### Task 1: Backend Foundation (Codex - 15-20h)
- **Action**: Setup Express/Hono app với middleware toàn cục (helmet, cors, logger, bodyParser, rate-limit, reqId)
- **Mirror**: Xem `apps/api/src/app.ts` làm template, thêm middlewares quan trọng
- **Validate**: `pnpm typecheck` pass, `pnpm lint` pass, test `POST /auth/register` với valid/invalid data

### Task 2: DB Schema Enhancement (Codex - 5-7h)
- **Action**: Thêm fields vào Prisma schema (isEmailVerified, lastLoginAt, loginIp, loginUserAgent); add Organization, Team, UserRole models để multi-tenant
- **Mirror**: Xem schema.prisma hiện tại, giữ nguyên pattern @@map, @default, @unique
- **Validate**: `pnpm --filter @ct4/db run db:generate` pass, `pnpm --filter @ct4/db run db:push` tạo migration

### Task 3: Auth Service & Routes (Codex - 10-12h)
- **Action**: Implement auth.service.ts (hash/compare password bcrypt, generate/sign JWT), auth.routes.ts (POST /register, POST /login)
- **Mirror**: Pattern từ `apps/api/src/routes/users.ts:8-50` - Zod schema, safeParse, createSuccessResponse/createErrorResponse
- **Validate**: Test cases: register user success, register duplicate email, login success/fail wrong password

### Task 4: RBAC & Protected Routes (Codex - 5-8h)
- **Action**: Tạo middleware auth.ts verify JWT, attach `c.user`; tạo middleware rbac cho roles (USER/ADMIN/MODERATOR)
- **Mirror**: `apps/api/src/app.ts:9-10` logger + cors patternExtend
- **Validate**: Test routes: GET /users (ADMIN only), GET /users/:id (any authenticated), POST /users (ADMIN only)

### Task 5: Frontend Landing Page (Claude - 8-10h)
- **Action**: Tạo landing page chuyên nghiệp với Next.js 15 App Router: Hero, features, CTA, social proof
- **Mirror**: `apps/web/src/app/page.tsx` pattern, dùng `@ct4/shared/constants` cho APP_NAME
- **Validate**: `pnpm dev` chạy được, page hiển thị đẹp trên mobile/desktop

### Task 6: Frontend Auth Pages (Claude - 8-10h)
- **Action**: Tạo login/register pages với form validation Zod (client-side), kết nối API backend
- **Mirror**: Pattern từ `pages/` Next.js, dùng Tailwind cho styling, toast notifications
- **Validate**: Submit form thành công/hiện error, redirect về dashboard sau login

### Task 7: Dashboard Scaffold (Claude - 6-8h)
- **Action**: Tạo sidebar navigation, topbar, layout wrapper cho dashboard pages (chưa có nội dung bên trong)
- **Mirror**: Pattern từ codebase, dùng `@ct4/ui` components khi có sẵn
- **Validate**: Nav bar hiển thị, responsive trên mobile

### Task 8: CI/CD & Docker (Codex - 8-10h)
- **Action**: Tạo Dockerfile cho api + web, docker-compose.yml, GitHub Actions workflow (lint, typecheck, test, build, push)
- **Mirror**: Best practices cho Node/Next.js production
- **Validate**: `docker compose up --build` chạy được, GitHub Actions workflow pass

### Task 9: Monitoring & Error Tracking (Codex - 3-5h)
- **Action**: Setup Sentry SDK cho Express app, config DSN, source maps
- **Mirror**: Xem package.json có sentry already chưa
- **Validate**: Test error lên Sentry dashboard có capture không

### Task 10: Testing Coverage (Codex + Claude - 5-8h)
- **Action**: Write vitest tests cho auth routes, user routes; test cases cover success, validation, RBAC failure
- **Mirror**: `apps/api/src/routes/users.test.ts` pattern nếu có, viết theo pattern existing tests
- **Validate**: `pnpm test` coverage >= 80%

## Dependencies
- **Bcryptjs** để hash password (production so sánh cost factor)
- **Jsonwebtoken** cho JWT tokens (access 15min, refresh 7days)
- **Stripe** SDK cho billing (ch Phase 3 sau)
- **Resend/ SendGrid** cho email verification
- **Redis** (tùy chọn cho rate-limit, session store)
- **Sentry** cho error tracking
- **Docker** + **Docker Compose** cho deployment

## Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| HIGH: Password hash bcrypt cost factor gây delay build/test | MEDIUM | Dùng cost=12 cho production, cost=8 cho test dev |
| HIGH: JWT secret management (env variables) | HIGH | Luôn dùng `.env` riêng cho production, never hardcode |
| MEDIUM: Multi-tenant DB query performance (1000+ organizations) | LOW | Index đúng userId/orgId, dùng prisma middleware nếu cần |
| MEDIUM: Email deliverability (SPF/DKIM cho Resend/SendGrid) | MEDIUM | Setup DNS records, dùng dedicated IP nếu cần |
| LOW: Rate limit绕过 qua IP change | LOW | Kết hợp với rate-limit per user (token) khi có auth |
| LOW: Docker compose conflict port development | LOW | Sử dụng port mapping rõ ràng (3000 cho web, 4000 cho api) |

## Acceptance Criteria (Phase 1)

- [ ] `pnpm typecheck` pass trên toàn bộ workspace
- [ ] `pnpm lint` pass (không warning/error)
- [ ] `pnpm test` pass với coverage >= 80%
- [ ] DB migration tạo thành công, schema match với Prisma schema
- [ ] Register API: POST /auth/register trả về 201 + user object (passwordHash NOT trả về)
- [ ] Login API: POST /auth/login trả về JWT access token + refresh token
- [ ] Middleware auth verify JWT thành công, attach `c.user` có `id, email, role`
- [ ] RBAC: USER có thể truy GET /users/:id (own profile) hoặc Admin routes, MODERATOR limited
- [ ] Landing page Next.js hiển thị đẹp tại `http://localhost:3000`
- [ ] Login form kết nối được với backend API

## Phase 2 (sau khi Phase 1 confirm): Stripe Billing, Organization, Admin Dashboard

**Kế hoạch Phase 2 sẽ include**: Stripe integration (subscriptions, webhooks), Organization model, Team management, Admin dashboard sidebar + CRUD users, Email verification flow, Password reset flow.

**WAITING FOR USER**: Bạn đồng ý Phase 1 plan trên và muốn bắt đầu implement không? (reply: "yes", "modify: [điều chỉnh]", hoặc "different approach")
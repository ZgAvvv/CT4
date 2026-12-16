# CT4 — Monorepo

Production-grade **pnpm + Turborepo** monorepo, thiết kế cho hai AI agent (Codex + Claude Code) cùng làm việc trên một
dự án.

## Cấu trúc

```
apps/
  web/       Next.js 14 (App Router)  — port 3000
  api/       Hono + @hono/node-server — port 4000
  worker/    Job worker (tsx + tsup)
packages/
  db/        Prisma + PostgreSQL (source of truth cho schema)
  shared/    Zod + utils + typed errors + response envelope
  ui/        React component library (Tailwind)
  testing/   Vitest utilities + mocks
  config/    Shared ESLint / Prettier / tsconfig
```

## Yêu cầu

- Node.js `>= 22`
- pnpm `>= 9`
- PostgreSQL (cho `@ct4/db`)

## Cài đặt & chạy dev

### 🚀 1 lệnh duy nhất (khuyên dùng)

```bash
pnpm setup
```

Script này tự động: `pnpm install` → copy `.env.example` → `prisma generate` → `db push` → `build` → `typecheck` →
`test`.

---

### Thủ công (nếu cần tùy biến)

```bash
pnpm install
cp .env.example .env   # sửa DATABASE_URL
pnpm db:push           # tạo/đồng bộ schema
pnpm db:generate
pnpm dev              # chạy web + api + worker (turbo)
```

Hoặc chạy từng app:

```bash
pnpm --filter @ct4/web dev
pnpm --filter @ct4/api dev
pnpm --filter @ct4/worker dev
```

## Scripts chính (root)

| Script                          | Mô tả                                                       |
| ------------------------------- | ----------------------------------------------------------- |
| `pnpm setup`                    | **1 lệnh: install + env + db + build + test** (khuyên dùng) |
| `pnpm dev`                      | Chạy 3 app song song (concurrently + turbo)                 |
| `pnpm build`                    | Build mọi package/app (turbo, cache incremental)            |
| `pnpm lint` / `lint:fix`        | ESLint mọi workspace                                        |
| `pnpm typecheck`                | `tsc --noEmit` mọi workspace                                |
| `pnpm test` / `test:watch`      | Vitest                                                      |
| `pnpm db:migrate` / `db:studio` | Prisma migrate / studio                                     |
| `pnpm changeset`                | Ghi changeset cho release                                   |
| `pnpm release`                  | `changeset publish`                                         |

## Quy ước

- Conventional commits: `feat(api): ...`, `fix(db): ...`
- Không commit `.env`, secrets; dùng `.env.example`
- Mọi dependency dùng chung phải khai báo bằng `catalog:` trong `pnpm-workspace.yaml`
- Response API thống nhất qua `createSuccessResponse` / `createErrorResponse` của `@ct4/shared`

## Dual-agent (Codex + Claude Code)

Xem [`AGENTS.md`](./AGENTS.md) — quy tắc chia domain, tránh conflict khi hai agent cùng edit.

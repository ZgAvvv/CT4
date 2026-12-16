# AGENTS.md — Quy tắc cho AI Agents (Codex + Claude Code)

File này là hợp đồng làm việc chung khi **hai agent** (Codex và Claude Code) cùng hoạt động trong repo này.

## Nguyên tắc cốt lõi

1. **Một file, một owner tại một thời điểm.** Agent nào sửa file nào thì phải thông báo trong PR/commit (prefix commit: `codex:` hoặc `claude:`).
2. **Không sửa cùng một file song song.** Nếu cần, agent B phải chờ commit của agent A merge rồi rebase.
3. **Không commit `.env`, `node_modules`, lockfile drift không giải thích được.**
4. **Mọi thay đổi phải pass:** `pnpm lint && pnpm typecheck && pnpm test` trước khi commit.

## Chia domain (tránh va chạm)

| Domain | Agent mặc định | Ghi chú |
| --- | --- | --- |
| `apps/web` (UI, pages, components) | Claude Code | Frontend + design |
| `apps/api` (routes, handlers) | Codex | Backend + validation |
| `apps/worker` (jobs, queues) | Codex | Backend async |
| `packages/db` (Prisma schema, migrations) | Codex | Schema là single source of truth |
| `packages/shared`, `packages/ui`, `packages/testing` | Claude Code | Shared code — cần review chéo |
| `packages/config`, root configs | Agent nào đề xuất | Phải được agent kia approve |

> Quy tắc "mặc định" không bắt buộc — nhưng **phải có lời đồng ý của agent kia** trước khi vượt domain.

## Quy trình làm việc

### Bắt đầu task
1. Tạo branch: `codex/<tên-task>` hoặc `claude/<tên-task>`.
2. Ghi task description ở commit message đầu tiên.

### Trong khi làm
- Chạy `pnpm dev` riêng trên port của mình (web: 3000, api: 4000) — không chiếm port của agent kia.
- Dùng `turbo` (cache incremental) để build/test thay vì chạy thủ công.

### Kết thúc task
1. `pnpm lint:fix && pnpm typecheck && pnpm test`.
2. Open PR với prefix `codex:` hoặc `claude:`.
3. **Agent kia review chéo** — bắt buộc, không self-approve.
4. Merge khi 2/2 agent approve.

## Red flags (đừng làm)

- ✏️ Edit `.env.example` mà không thêm biến mới có comment giải thích.
- ✏️ Đổi `catalog:` version mà không check ảnh hưởng tới mọi workspace.
- ✏️ Thêm dependency mới mà không cân nhắc package `shared`/`config` có thể chứa được.
- ✏️ Commit lockfile (`pnpm-lock.yaml`) thay đổi không có giải thích trong PR.

## Sync giữa 2 máy / 2 session

```bash
pnpm sync:codex    # git pull + pnpm install (chạy bên phía Codex)
pnpm sync:claude   # git pull + pnpm install (chạy bên phía Claude)
```

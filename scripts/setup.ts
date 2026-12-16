#!/usr/bin/env tsx
/**
 * CT4 Monorepo - One-command setup
 * Usage: pnpm setup  (or: node scripts/setup.js)
 * Runs: install deps -> copy .env -> prisma generate -> db push -> verify
 */

import { existsSync, copyFileSync } from 'fs';
import { resolve } from 'path';

import { $ } from 'zx';

$.verbose = false;

const ROOT = resolve(__dirname, '..');
const ENV_EXAMPLE = resolve(ROOT, '.env.example');
const ENV_FILE = resolve(ROOT, '.env');

function step(name: string) {
  console.log(`\n🔷  ${name}`);
}

async function checkVersions() {
  step('Kiểm tra Node.js & pnpm');
  const nodeVer = (await $`node --version`).stdout.trim();
  const pnpmVer = (await $`pnpm --version`).stdout.trim();
  console.log(`   Node: ${nodeVer}  (yêu cầu ≥22)`);
  console.log(`   pnpm: ${pnpmVer}  (yêu cầu ≥9)`);

  const nodeMajor = Number(nodeVer.replace('v', '').split('.')[0]);
  const pnpmMajor = Number(pnpmVer.split('.')[0]);

  if (nodeMajor < 22) {
    console.error('❌ Node.js ≥ 22 required');
    process.exit(1);
  }
  if (pnpmMajor < 9) {
    console.error('❌ pnpm ≥ 9 required');
    process.exit(1);
  }
  console.log('✅  Version OK');
}

async function installDeps() {
  step('Cài đặt dependencies (pnpm install)');
  await $`pnpm install`;
  console.log('✅  Dependencies installed');
}

function setupEnv() {
  step('Thiết lập .env');
  if (existsSync(ENV_FILE)) {
    console.log('   .env đã tồn tại — bỏ qua');
    return;
  }
  if (!existsSync(ENV_EXAMPLE)) {
    console.error('❌ .env.example not found');
    process.exit(1);
  }
  copyFileSync(ENV_EXAMPLE, ENV_FILE);
  console.log('✅  .env created from .env.example');
  console.log('   ⚠️  Chỉnh sửa DATABASE_URL trong .env nếu PostgreSQL không chạy localhost:5432');
}

async function setupDatabase() {
  step('Thiết lập Database (Prisma generate + db push)');
  await $`pnpm db:generate`;
  await $`pnpm db:push`;
  console.log('✅  Database schema synced');
}

async function verifyBuild() {
  step('Verify build & typecheck');
  await $`pnpm build`;
  await $`pnpm typecheck`;
  console.log('✅  Build & typecheck passed');
}

async function runTests() {
  step('Chạy test suite');
  await $`pnpm test`;
  console.log('✅  All tests passed');
}

async function main() {
  console.log('╔══════════════════════════════════════╗');
  console.log('║   CT4 SaaS Boilerplate — Setup      ║');
  console.log('╚══════════════════════════════════════╝');

  await checkVersions();
  await installDeps();
  setupEnv();
  await setupDatabase();
  await verifyBuild();
  await runTests();

  console.log('\n╔══════════════════════════════════════╗');
  console.log('║   🎉  Setup hoàn tất!                ║');
  console.log('╚══════════════════════════════════════╝');
  console.log('\nChạy dev:');
  console.log('  pnpm dev              # web + api + worker (turbo)');
  console.log('  pnpm --filter @ct4/web dev   # chỉ web');
  console.log('  pnpm --filter @ct4/api dev   # chỉ api');
  console.log('\nDatabase:');
  console.log('  pnpm db:studio        # Prisma Studio');
  console.log('  pnpm db:migrate       # Tạo migration');
  console.log('\nLưu ý: PostgreSQL phải đang chạy (DATABASE_URL trong .env)');
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('\n❌  Setup failed:', msg);
  process.exit(1);
});

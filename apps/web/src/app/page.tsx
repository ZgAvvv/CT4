import { APP_NAME } from '@ct4/shared/constants';

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <h1 className="text-4xl font-bold tracking-tight text-slate-900">{APP_NAME}</h1>
      <p className="mt-4 max-w-xl text-center text-lg text-slate-600">
        Professional monorepo for dual AI agent collaboration (Codex + Claude Code).
      </p>
      <div className="mt-8 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
        Get started: <code className="font-mono">pnpm dev</code>
      </div>
    </main>
  );
}

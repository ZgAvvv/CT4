import { DashboardLayout } from '@/components/dashboard-layout';

export default function DashboardPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="mt-1 text-slate-500">Welcome to your CT4 SaaS dashboard</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-medium text-slate-900">Users Management</h3>
            <p className="mt-2 text-sm text-slate-500">
              Manage user accounts, roles, and permissions
            </p>
            <a
              href="/dashboard/users"
              className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-500"
            >
              View Users →
            </a>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-medium text-slate-900">Organizations</h3>
            <p className="mt-2 text-sm text-slate-500">Manage organizations and team memberships</p>
            <a
              href="/dashboard/organizations"
              className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-500"
            >
              View Organizations →
            </a>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-medium text-slate-900">API Health</h3>
            <p className="mt-2 text-sm text-slate-500">Check API status and uptime</p>
            <a
              href="http://localhost:4000/api/health"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-500"
            >
              API Health Check →
            </a>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

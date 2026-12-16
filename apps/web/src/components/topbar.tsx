import Link from 'next/link';

export function Topbar() {
  return (
    <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm">
      <div className="flex items-center gap-4">
        <Link
          href="/"
          className="flex items-center gap-2 font-medium text-slate-800 transition-colors hover:text-blue-600"
        >
          CT4
        </Link>
      </div>
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 text-sm text-slate-500 transition-colors hover:text-slate-800"
        >
          Dashboard
        </Link>
        <div className="relative">
          <button
            aria-haspopup="true"
            aria-label="User menu"
            className="flex items-center gap-2 rounded-md p-2 text-slate-400 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-300"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 19l9 2v-9a5 5 0 0 0-5-5H5a5 5 0 0 0-5 5v9l9-2" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </button>
          <div
            className="absolute right-0 z-10 mt-2 w-48 rounded-md border border-slate-200 bg-white py-1 shadow-lg"
            role="menu"
            aria-orientation="vertical"
          >
            <div className="px-2 py-1 text-sm text-slate-500">Account</div>
            <a
              href="/dashboard/settings"
              className="block px-4 py-2 text-sm text-slate-800 hover:bg-slate-100"
            >
              Settings
            </a>
            <a
              href="/auth/logout"
              className="block w-full px-4 py-2 text-sm text-slate-800 hover:bg-red-100"
            >
              Logout
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}

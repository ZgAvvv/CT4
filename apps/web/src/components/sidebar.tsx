import Link from 'next/link';

export function Sidebar() {
  return (
    <nav className="flex h-screen w-64 flex-shrink-0 border-r border-slate-700 bg-slate-800 p-4 text-white">
      <div className="mb-6 flex h-14 items-center justify-center text-xl font-bold">CT4</div>
      <ul className="flex flex-col space-y-2">
        <li>
          <Link
            href="/dashboard"
            className="flex items-center rounded-md px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="mr-2 h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 12l2-2m6 8l2-2m6 8l2-2m-6-4l2-2m6 4l2-2m2-8l2-2" />
            </svg>
            Dashboard
          </Link>
        </li>
        <li>
          <Link
            href="/dashboard/users"
            className="flex items-center rounded-md px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="mr-2 h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            Users
          </Link>
        </li>
        <li>
          <Link
            href="/dashboard/organizations"
            className="flex items-center rounded-md px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="mr-2 h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <polyline points="18 20 12 12 6 20" />
            </svg>
            Organizations
          </Link>
        </li>
        <li>
          <Link
            href="/orchestrator"
            className="flex items-center rounded-md px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="mr-2 h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <path d="M8 21h8" />
              <path d="M12 17v4" />
            </svg>
            Orchestrator
          </Link>
        </li>
      </ul>
    </nav>
  );
}

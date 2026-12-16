'use client';

import { useState, useEffect, useRef } from 'react';

import { DashboardLayout } from '@/components/dashboard-layout';

interface Task {
  id: string;
  title: string;
  prompt?: string;
  status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';
  createdAt: string;
  updatedAt: string;
  subTasks: SubTask[];
}

interface SubTask {
  id: string;
  taskId: string;
  agent?: string;
  branch?: string;
  status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';
  logs?: string;
  createdAt: string;
  updatedAt: string;
}

interface PaginatedResponse {
  tasks: Task[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { message: string };
}

const API_BASE = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000/api';

function getStatusColor(status: string): string {
  switch (status) {
    case 'DONE':
      return 'text-green-600 bg-green-100';
    case 'FAILED':
      return 'text-red-600 bg-red-100';
    case 'RUNNING':
      return 'text-blue-600 bg-blue-100';
    default:
      return 'text-slate-600 bg-slate-100';
  }
}

function getStatusEmoji(status: string): string {
  switch (status) {
    case 'DONE':
      return '✅';
    case 'FAILED':
      return '❌';
    case 'RUNNING':
      return '🔄';
    default:
      return '⏳';
  }
}

export default function OrchestratorPage() {
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch tasks
  const fetchTasks = async (pageNum = 1) => {
    try {
      const response = await fetch(`${API_BASE}/orchestrate?page=${pageNum}&limit=10`);
      const data = (await response.json()) as ApiResponse<PaginatedResponse>;
      if (data.success && data.data) {
        setTasks(data.data.tasks);
        setPage(data.data.pagination.page);
        setTotalPages(data.data.pagination.totalPages);
      }
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
    }
  };

  // Fetch single task with subtasks
  const fetchTask = async (taskId: string) => {
    try {
      const response = await fetch(`${API_BASE}/orchestrate/${taskId}`);
      const data = (await response.json()) as ApiResponse<Task>;
      if (data.success && data.data) {
        setSelectedTask(data.data);
      }
    } catch (err) {
      console.error('Failed to fetch task:', err);
    }
  };

  // Start polling for a task
  const startPolling = (taskId: string) => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
    }
    pollingRef.current = setInterval(() => {
      void fetchTask(taskId);
      void fetchTasks(page);
    }, 2000);
  };

  // Stop polling
  const stopPolling = () => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  };

  // Create new task
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/orchestrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), title: prompt.slice(0, 100) }),
      });
      const data = (await response.json()) as ApiResponse<Task>;

      if (data.success && data.data) {
        setPrompt('');
        void fetchTasks(1);
        startPolling(data.data.id);
      } else {
        setError(data.error?.message ?? 'Failed to create task');
      }
    } catch (err) {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle task selection
  const handleTaskClick = (task: Task) => {
    setSelectedTask(task);
    startPolling(task.id);
  };

  // Cleanup on unmount
  useEffect(() => {
    void fetchTasks(1);
    return () => stopPolling();
  }, []);

  // Stop polling when selected task completes
  useEffect(() => {
    if (selectedTask) {
      const allDone =
        selectedTask.subTasks.length > 0 &&
        selectedTask.subTasks.every((st) => st.status === 'DONE' || st.status === 'FAILED');
      if (allDone) {
        stopPolling();
      }
    }
  }, [selectedTask]);

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Multi-Agent Orchestrator</h1>
          <p className="mt-1 text-slate-500">
            Run multi-agent workflows powered by FreeLLMAPI (model: auto)
          </p>
        </div>

        {/* Create Task Form */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-medium text-slate-900">Create New Task</h2>
          <form
            onSubmit={(e) => {
              void handleCreateTask(e);
            }}
            className="mt-4 space-y-4"
          >
            <div>
              <label htmlFor="prompt" className="block text-sm font-medium text-slate-700">
                Prompt / Task Description
              </label>
              <textarea
                id="prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={4}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                placeholder="Describe the task you want the agents to perform..."
                disabled={isLoading}
              />
            </div>
            {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-600">{error}</div>}
            <button
              type="submit"
              disabled={isLoading || !prompt.trim()}
              className="inline-flex items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? 'Creating...' : 'Run Orchestration'}
            </button>
          </form>
        </div>

        {/* Task List */}
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="text-lg font-medium text-slate-900">Recent Tasks</h2>
          </div>

          {tasks.length === 0 ? (
            <div className="px-6 py-12 text-center text-slate-500">
              No tasks yet. Create your first orchestration task above.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  onClick={() => handleTaskClick(task)}
                  className="cursor-pointer px-6 py-4 transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-3">
                        <h3 className="truncate font-medium text-slate-900">{task.title}</h3>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(task.status)}`}
                        >
                          {getStatusEmoji(task.status)} {task.status}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-500">{task.prompt}</p>
                      <div className="mt-2 flex items-center gap-4 text-xs text-slate-400">
                        <span>{new Date(task.createdAt).toLocaleString()}</span>
                        <span>{task.subTasks.length} subtasks</span>
                      </div>
                    </div>
                    <svg
                      className="h-5 w-5 flex-shrink-0 text-slate-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M9 5l7 7-7 7"
                      />
                    </svg>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
              <span className="text-sm text-slate-500">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    void fetchTasks(page - 1);
                  }}
                  disabled={page === 1}
                  className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50 disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  onClick={() => {
                    void fetchTasks(page + 1);
                  }}
                  disabled={page === totalPages}
                  className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Task Detail / Subtask Cards */}
        {selectedTask && (
          <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-medium text-slate-900">{selectedTask.title}</h2>
                <p className="text-sm text-slate-500">{selectedTask.prompt}</p>
              </div>
              <button
                onClick={() => {
                  setSelectedTask(null);
                  stopPolling();
                }}
                className="text-sm text-slate-500 hover:text-slate-700"
              >
                Close
              </button>
            </div>

            <div className="p-6">
              {selectedTask.subTasks.length === 0 ? (
                <div className="py-8 text-center text-slate-500">
                  No subtasks yet. The orchestrator is preparing...
                </div>
              ) : (
                <div className="space-y-4">
                  {selectedTask.subTasks.map((subtask) => (
                    <SubtaskCard key={subtask.id} subtask={subtask} />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function SubtaskCard({ subtask }: { subtask: SubTask }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(subtask.status)}`}
          >
            {getStatusEmoji(subtask.status)} {subtask.status}
          </span>
          <div>
            <p className="font-medium text-slate-900">{subtask.agent ?? 'Unknown Agent'}</p>
            {subtask.branch && (
              <p className="font-mono text-xs text-slate-500">Branch: {subtask.branch}</p>
            )}
          </div>
        </div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-sm text-slate-500 hover:text-slate-700"
        >
          {expanded ? 'Hide Logs' : 'Show Logs'}
        </button>
      </div>

      {expanded && subtask.logs && (
        <div className="mt-3 max-h-96 overflow-auto rounded-md bg-slate-900 p-4">
          <pre className="whitespace-pre-wrap font-mono text-sm text-green-300">{subtask.logs}</pre>
        </div>
      )}

      {expanded && !subtask.logs && (
        <div className="mt-3 text-sm text-slate-500">No logs available yet.</div>
      )}
    </div>
  );
}

import React from "react";

export function DashboardSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        <div className="h-6 w-40 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="flex items-center gap-3">
          <div className="h-8 w-24 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-2">
            <div className="h-7 w-64 rounded-md bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-4 w-80 rounded-md bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-28 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-9 w-28 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-8 w-20 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            </div>
          ))}
        </div>
        <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      </main>
    </div>
  );
}

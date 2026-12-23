"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  FolderGit2,
  PlayCircle,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  Terminal,
  Activity
} from "lucide-react";
import { api } from "@/lib/api";

export default function OverviewPage() {
  const [stats, setStats] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, projectsData, activityData] = await Promise.all([
        api.getOverviewStats(),
        api.getProjects(),
        api.getActivity()
      ]);
      setStats(statsData);
      setProjects(projectsData);
      setActivities(activityData.slice(0, 6));
    } catch (err: any) {
      setError(err.message || "Failed to load dashboard data");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <RefreshCw size={28} className="animate-spin text-emerald-400" />
        <span className="font-mono text-xs text-slate-400">Loading operational quality metrics...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 max-w-xl mx-auto space-y-3">
        <div className="flex items-center gap-2 font-bold text-sm">
          <AlertTriangle size={18} />
          <span>Dashboard Synchronization Error</span>
        </div>
        <p className="text-xs text-slate-300">{error}</p>
        <button
          onClick={loadDashboardData}
          className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-xs font-mono rounded-md transition"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const passRate =
    stats && stats.total_passed + stats.total_failed > 0
      ? Math.round((stats.total_passed / (stats.total_passed + stats.total_failed)) * 100)
      : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Top Banner / Welcome */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Quality Operations Dashboard</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Real-time verification telemetry • Connected to PostgreSQL
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadDashboardData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900/60 hover:bg-slate-800 text-xs font-mono text-slate-300 transition"
          >
            <RefreshCw size={13} />
            <span>Refresh Telemetry</span>
          </button>
          <Link
            href="/app/execution"
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow-sm"
          >
            <PlayCircle size={14} />
            <span>Execute Test Suite</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Projects */}
        <Link
          href="/app/projects"
          className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition space-y-2 block"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono uppercase tracking-wider font-semibold">Active Projects</span>
            <FolderGit2 size={16} className="text-emerald-400" />
          </div>
          <div className="text-3xl font-bold text-white font-mono">{stats?.total_projects || 0}</div>
          <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1">
            <span>Inspect repositories & specs</span>
            <ArrowRight size={11} />
          </div>
        </Link>

        {/* Test Pass Rate */}
        <Link
          href="/app/execution"
          className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition space-y-2 block"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono uppercase tracking-wider font-semibold">Pass Rate</span>
            <CheckCircle2 size={16} className={passRate === 100 ? "text-emerald-400" : "text-amber-400"} />
          </div>
          <div className="text-3xl font-bold font-mono text-white">
            {passRate}%
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {stats?.total_passed || 0} passed / {stats?.total_failed || 0} failed
          </div>
        </Link>

        {/* Critical Defects */}
        <Link
          href="/app/analysis"
          className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition space-y-2 block"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono uppercase tracking-wider font-semibold">Critical Defects</span>
            <AlertTriangle size={16} className={stats?.critical_findings > 0 ? "text-rose-400" : "text-slate-500"} />
          </div>
          <div className="text-3xl font-bold font-mono text-rose-400">
            {stats?.critical_findings || 0}
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            {stats?.high_findings || 0} high • {stats?.medium_findings || 0} medium
          </div>
        </Link>

        {/* Quality Gate Status */}
        <Link
          href="/app/quality-gates"
          className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition space-y-2 block"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono uppercase tracking-wider font-semibold">Release Gate</span>
            <ShieldCheck size={16} className="text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono text-emerald-400 pt-1 uppercase">
            Active
          </div>
          <div className="text-[11px] text-slate-400 font-mono">
            Strict Production Policy
          </div>
        </Link>
      </div>

      {/* Execution Trend & Failures Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Execution Trends Table / Visualization */}
        <div className="lg:col-span-7 p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <TrendingUp size={16} className="text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Recent Test Runs Timeline</h3>
            </div>
            <Link href="/app/execution" className="text-xs font-mono text-emerald-400 hover:underline">
              View all runs →
            </Link>
          </div>

          {stats?.execution_trends && stats.execution_trends.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800">
                    <th className="pb-2 font-medium">Run ID</th>
                    <th className="pb-2 font-medium">Outcome</th>
                    <th className="pb-2 font-medium">Passed</th>
                    <th className="pb-2 font-medium">Failed</th>
                    <th className="pb-2 font-medium">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {stats.execution_trends.map((t: any) => (
                    <tr key={t.run_id} className="hover:bg-slate-800/30 transition">
                      <td className="py-2.5 font-bold text-white">#{t.run_id}</td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            t.failed === 0
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                          }`}
                        >
                          {t.failed === 0 ? "PASSED" : "FAILED"}
                        </span>
                      </td>
                      <td className="py-2.5 text-emerald-400">{t.passed}</td>
                      <td className="py-2.5 text-rose-400">{t.failed}</td>
                      <td className="py-2.5 text-slate-400">{t.duration}s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-10 text-xs text-slate-400 font-mono space-y-2">
              <p>No test runs recorded yet.</p>
              <Link href="/app/execution" className="text-emerald-400 underline">
                Trigger first isolated test run
              </Link>
            </div>
          )}
        </div>

        {/* Latest Failures Requiring Attention */}
        <div className="lg:col-span-5 p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-rose-400" />
              <h3 className="text-sm font-semibold text-white">Failures Requiring Investigation</h3>
            </div>
            <Link href="/app/investigation" className="text-xs font-mono text-emerald-400 hover:underline">
              Investigate →
            </Link>
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto">
            {stats?.recent_failures && stats.recent_failures.length > 0 ? (
              stats.recent_failures.map((f: any) => (
                <div key={f.result_id} className="p-3 rounded-lg border border-slate-800/80 bg-slate-950/60 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-rose-300">{f.test_name}</span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-rose-500/20 text-rose-400 border border-rose-500/30">
                      {f.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono line-clamp-2">
                    {f.error_message}
                  </p>
                  <div className="pt-1 flex justify-end">
                    <Link
                      href={`/app/investigation?result_id=${f.result_id}`}
                      className="text-[10px] font-mono font-semibold text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <span>Investigate Evidence</span>
                      <ArrowRight size={10} />
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-10 text-xs text-slate-400 font-mono">
                No active test failures. All test suites green!
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Activity Log Stream */}
      <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Activity size={16} className="text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Audit Trail & Autonomous Activity</h3>
          </div>
          <Link href="/app/activity" className="text-xs font-mono text-emerald-400 hover:underline">
            Full audit log →
          </Link>
        </div>

        <div className="divide-y divide-slate-800/60 text-xs">
          {activities.map((act) => (
            <div key={act.id} className="py-3 flex items-start justify-between gap-4">
              <div>
                <div className="font-semibold text-slate-200">{act.title}</div>
                <div className="text-slate-400 text-[11px] mt-0.5">{act.description}</div>
              </div>
              <span className="font-mono text-[10px] text-slate-400 shrink-0">
                {new Date(act.created_at).toLocaleTimeString()}
              </span>
            </div>
          ))}
          {activities.length === 0 && (
            <div className="py-6 text-center text-xs text-slate-400 font-mono">
              No recent activity recorded.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

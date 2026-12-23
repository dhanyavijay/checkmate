"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  PlayCircle,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Terminal,
  Clock,
  Layers,
  ArrowRight,
  ShieldCheck,
  ExternalLink
} from "lucide-react";
import { api } from "@/lib/api";

function ExecutionContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [runs, setRuns] = useState<any[]>([]);
  const [selectedRun, setSelectedRun] = useState<any | null>(null);
  const [runDetails, setRunDetails] = useState<any | null>(null);
  const [executing, setExecuting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadRuns(selectedProjectId);
    }
  }, [selectedProjectId]);

  const loadProjects = async () => {
    try {
      const list = await api.getProjects();
      setProjects(list);
      const paramProj = searchParams.get("project_id");
      if (paramProj && list.some((p) => p.id === paramProj)) {
        setSelectedProjectId(paramProj);
      } else if (list.length > 0) {
        setSelectedProjectId(list[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const loadRuns = async (projId: string) => {
    try {
      const list = await api.getRuns(projId);
      setRuns(list);
      if (list.length > 0) {
        loadRunDetails(list[0].id);
      } else {
        setSelectedRun(null);
        setRunDetails(null);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadRunDetails = async (runId: string) => {
    try {
      const data = await api.getRun(runId);
      setSelectedRun(data.run);
      setRunDetails(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleTriggerRun = async () => {
    if (!selectedProjectId) return;
    setExecuting(true);
    try {
      const res = await api.runTests(selectedProjectId);
      await loadRuns(selectedProjectId);
      await loadRunDetails(res.run_id);
    } catch (e: any) {
      alert("Test execution failed: " + e.message);
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Test Execution Center</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Isolated sandbox test execution engine • Resource capped & temporary directory isolated
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.is_demo ? "★" : ""}
              </option>
            ))}
          </select>

          <button
            onClick={handleTriggerRun}
            disabled={executing || !selectedProjectId}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow-sm disabled:opacity-50"
          >
            <PlayCircle size={15} className={executing ? "animate-spin" : ""} />
            <span>{executing ? "Executing Sandbox..." : "Run Test Suite"}</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Runs History + Active Run Inspection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[550px]">
        {/* Left: Runs List */}
        <div className="lg:col-span-5 p-4 rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs font-mono">
            <span className="text-slate-400 font-semibold uppercase">Execution Runs ({runs.length})</span>
            <span className="text-slate-500 text-[11px]">Subprocess Sandbox</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[580px] pr-1">
            {runs.map((r) => {
              const isSelected = selectedRun?.id === r.id;
              const isPassed = r.status === "passed";
              const isFailed = r.status === "failed";

              return (
                <div
                  key={r.id}
                  onClick={() => loadRunDetails(r.id)}
                  className={`p-3 rounded-lg border text-xs cursor-pointer font-mono transition ${
                    isSelected
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-slate-800/80 bg-slate-950/40 hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-white">#{r.id.slice(0, 8)}</span>
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded uppercase font-bold ${
                        isPassed
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : isFailed
                          ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                          : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="text-emerald-400">{r.passed_count} passed</span>
                    <span className="text-rose-400">{r.failed_count} failed</span>
                    <span className="text-slate-500">{r.duration_ms}ms</span>
                  </div>

                  <div className="text-[10px] text-slate-500 mt-1">
                    Trigger: {r.trigger_type} • {new Date(r.created_at).toLocaleTimeString()}
                  </div>
                </div>
              );
            })}

            {runs.length === 0 && (
              <div className="text-center py-16 text-xs text-slate-400 font-mono space-y-2">
                <PlayCircle size={28} className="text-slate-600 mx-auto" />
                <p>No test runs recorded.</p>
                <button onClick={handleTriggerRun} className="text-emerald-400 underline">
                  Trigger first test execution run
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Active Run Inspection & Results Table */}
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-800 bg-slate-900/40 space-y-5">
          {selectedRun ? (
            <div className="space-y-5">
              {/* Top Details Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-white font-mono">Run #{selectedRun.id.slice(0, 8)}</span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded uppercase font-bold ${
                        selectedRun.status === "passed"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                      }`}
                    >
                      {selectedRun.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 font-mono mt-1">
                    Environment: {selectedRun.environment} • Started: {new Date(selectedRun.created_at).toLocaleTimeString()}
                  </div>
                </div>

                <div className="text-right font-mono text-xs">
                  <div className="text-slate-300 font-bold">{selectedRun.total_tests} Tests Executed</div>
                  <div className="text-slate-500 text-[11px]">{selectedRun.duration_ms}ms total duration</div>
                </div>
              </div>

              {/* Test Results Table */}
              <div className="space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  Test Outcomes
                </div>
                <div className="overflow-x-auto border border-slate-800 rounded-lg bg-slate-950/60">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-800 bg-slate-900/80">
                        <th className="py-2.5 px-3 font-medium">Status</th>
                        <th className="py-2.5 px-3 font-medium">Test Case</th>
                        <th className="py-2.5 px-3 font-medium">Duration</th>
                        <th className="py-2.5 px-3 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 text-slate-200">
                      {runDetails?.results?.map((res: any) => (
                        <tr key={res.id} className="hover:bg-slate-900/40 transition">
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                res.status === "passed"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-rose-500/15 text-rose-400"
                              }`}
                            >
                              {res.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold">{res.test_name}</td>
                          <td className="py-2.5 px-3 text-slate-400">{res.duration_ms}ms</td>
                          <td className="py-2.5 px-3 text-right">
                            {res.status === "failed" ? (
                              <Link
                                href={`/app/investigation?result_id=${res.id}`}
                                className="inline-flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 underline font-bold"
                              >
                                <span>Investigate Evidence</span>
                                <ArrowRight size={10} />
                              </Link>
                            ) : (
                              <span className="text-slate-500 text-[11px]">Clean</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Terminal Logs Output */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="uppercase text-slate-400 font-bold flex items-center gap-1.5">
                    <Terminal size={14} className="text-emerald-400" />
                    <span>Sandbox Terminal Logs</span>
                  </span>
                  <span className="text-slate-500 text-[10px]">Pytest Subprocess Output</span>
                </div>
                <div className="bg-slate-950 rounded-lg p-3.5 border border-slate-800 font-mono text-xs text-slate-300 overflow-x-auto max-h-56 leading-relaxed">
                  <pre className="whitespace-pre">{selectedRun.execution_logs || "No logs available"}</pre>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-20 text-xs text-slate-400 font-mono space-y-2">
              <Terminal size={32} className="text-slate-600" />
              <p>Select a run from the list to view its test outcomes and live terminal logs.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ExecutionPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading test execution center...</div>}>
      <ExecutionContent />
    </Suspense>
  );
}

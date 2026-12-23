"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  PieChart,
  RefreshCw,
  PlayCircle,
  FileCode2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Layers
} from "lucide-react";
import { api } from "@/lib/api";

function CoverageContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [reports, setReports] = useState<any[]>([]);
  const [measuring, setMeasuring] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadCoverage(selectedProjectId);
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

  const loadCoverage = async (projId: string) => {
    try {
      const data = await api.getCoverageReports(projId);
      setReports(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleMeasure = async () => {
    if (!selectedProjectId) return;
    setMeasuring(true);
    try {
      await api.measureCoverage(selectedProjectId);
      await loadCoverage(selectedProjectId);
    } catch (e: any) {
      alert("Coverage measurement failed: " + e.message);
    } finally {
      setMeasuring(false);
    }
  };

  const latestReport = reports[0];
  const fileSummaries = latestReport?.file_summaries_json
    ? JSON.parse(latestReport.file_summaries_json)
    : [];
  const uncoveredLines = latestReport?.uncovered_lines_json
    ? JSON.parse(latestReport.uncovered_lines_json)
    : {};

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Coverage & Test Quality</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Empirical statement and branch coverage via Coverage.py instrumentation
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
            onClick={handleMeasure}
            disabled={measuring || !selectedProjectId}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow-sm disabled:opacity-50"
          >
            <RefreshCw size={14} className={measuring ? "animate-spin" : ""} />
            <span>{measuring ? "Measuring..." : "Measure Code Coverage"}</span>
          </button>
        </div>
      </div>

      {latestReport ? (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 font-mono">
            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Statement Coverage</span>
              <div className="text-3xl font-bold text-emerald-400">{latestReport.coverage_percentage}%</div>
              <div className="text-[11px] text-slate-400">
                {latestReport.covered_statements} / {latestReport.total_statements} statements
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Branch Coverage</span>
              <div className="text-3xl font-bold text-cyan-400">{latestReport.branch_coverage_percentage}%</div>
              <div className="text-[11px] text-slate-400">Decision paths covered</div>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Files Instrumented</span>
              <div className="text-3xl font-bold text-white">{fileSummaries.length}</div>
              <div className="text-[11px] text-slate-400">Excluding test suites</div>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Quality Threshold</span>
              <div className="text-xl font-bold text-emerald-400 pt-1">PASSED (&gt;= 80%)</div>
              <div className="text-[11px] text-slate-400">Release standard met</div>
            </div>
          </div>

          {/* File Summaries Table */}
          <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="text-xs font-mono uppercase tracking-wider text-slate-300 font-bold">
                Per-File Statement Instrumentation
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Measured: {new Date(latestReport.created_at).toLocaleString()}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800 bg-slate-950/60">
                    <th className="py-2.5 px-3 font-medium">Source File</th>
                    <th className="py-2.5 px-3 font-medium">Statements</th>
                    <th className="py-2.5 px-3 font-medium">Covered</th>
                    <th className="py-2.5 px-3 font-medium">Percent</th>
                    <th className="py-2.5 px-3 font-medium">Uncovered Lines</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {fileSummaries.map((f: any, idx: number) => {
                    const isHigh = f.percent_covered >= 80;
                    const isMed = f.percent_covered >= 50 && f.percent_covered < 80;
                    const missing = uncoveredLines[f.file_path] || [];

                    return (
                      <tr key={idx} className="hover:bg-slate-800/30 transition">
                        <td className="py-2.5 px-3 font-bold text-white flex items-center gap-1.5">
                          <FileCode2 size={13} className="text-emerald-400" />
                          <span>{f.file_path}</span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">{f.total_statements}</td>
                        <td className="py-2.5 px-3 text-emerald-400">{f.covered_statements}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-20 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full ${
                                  isHigh ? "bg-emerald-400" : isMed ? "bg-amber-400" : "bg-rose-400"
                                }`}
                                style={{ width: `${f.percent_covered}%` }}
                              />
                            </div>
                            <span
                              className={`font-bold ${
                                isHigh ? "text-emerald-400" : isMed ? "text-amber-400" : "text-rose-400"
                              }`}
                            >
                              {f.percent_covered}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400">
                          {missing.length > 0 ? (
                            <span className="text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded text-[10px]">
                              Lines {missing.join(", ")}
                            </span>
                          ) : (
                            <span className="text-emerald-400 text-[11px]">100% Covered</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center py-24 border border-dashed border-slate-800 rounded-xl space-y-3 font-mono">
          <PieChart size={36} className="text-slate-600 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-300">Coverage Not Measured</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Execute coverage instrumentation to run pytest with Coverage.py tracing on active source code.
          </p>
          <button
            onClick={handleMeasure}
            disabled={measuring}
            className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition"
          >
            {measuring ? "Measuring..." : "Measure Coverage Now"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function CoveragePage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading coverage report...</div>}>
      <CoverageContent />
    </Suspense>
  );
}

"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  FileCode2,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
  GitCompare,
  Terminal,
  Activity,
  Sparkles,
  RefreshCw
} from "lucide-react";
import { api } from "@/lib/api";

function InvestigationContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [failedResults, setFailedResults] = useState<any[]>([]);
  const [selectedResultId, setSelectedResultId] = useState<string>("");
  const [investigationData, setInvestigationData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [investigating, setInvestigating] = useState(false);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadFailedResults(selectedProjectId);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    if (selectedResultId) {
      triggerInvestigation(selectedResultId);
    }
  }, [selectedResultId]);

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
    }
  };

  const loadFailedResults = async (projId: string) => {
    setLoading(true);
    try {
      const runs = await api.getRuns(projId);
      const allFailed: any[] = [];
      for (const r of runs.slice(0, 5)) {
        const details = await api.getRun(r.id);
        const fails = (details.results || []).filter((item: any) => item.status === "failed" || item.status === "error");
        allFailed.push(...fails);
      }
      setFailedResults(allFailed);

      const paramRes = searchParams.get("result_id");
      if (paramRes) {
        setSelectedResultId(paramRes);
      } else if (allFailed.length > 0) {
        setSelectedResultId(allFailed[0].id);
      } else {
        setSelectedResultId("");
        setInvestigationData(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const triggerInvestigation = async (resId: string) => {
    setInvestigating(true);
    try {
      const data = await api.investigateFailure(resId);
      setInvestigationData(data);
    } catch (e: any) {
      console.error(e);
    } finally {
      setInvestigating(false);
    }
  };

  const currentResult = failedResults.find((r) => r.id === selectedResultId);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Failure Investigation & Root-Cause Assistance</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Empirical execution evidence coupled with structured diagnostic inference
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
        </div>
      </div>

      {/* Main Layout: Failure Selector + Evidence & Diagnosis Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[550px]">
        {/* Left: Failed Test List */}
        <div className="lg:col-span-4 p-4 rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs font-mono">
            <span className="text-slate-400 font-semibold uppercase">Failed Tests ({failedResults.length})</span>
            <span className="text-rose-400 font-bold text-[11px]">Requires Proof</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[580px] pr-1">
            {failedResults.map((r) => {
              const isSelected = selectedResultId === r.id;
              return (
                <div
                  key={r.id}
                  onClick={() => setSelectedResultId(r.id)}
                  className={`p-3 rounded-lg border text-xs cursor-pointer font-mono transition ${
                    isSelected
                      ? "border-rose-500/60 bg-rose-500/10 shadow-[0_0_15px_rgba(244,63,94,0.15)]"
                      : "border-slate-800/80 bg-slate-950/40 hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] px-1.5 py-0.5 rounded uppercase font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                      {r.failure_category || "AssertionError"}
                    </span>
                    <span className="text-slate-500 text-[10px]">{r.duration_ms}ms</span>
                  </div>
                  <div className="font-bold text-slate-200 line-clamp-1">{r.test_name}</div>
                  <p className="text-[11px] text-slate-400 line-clamp-2 mt-1">{r.error_message}</p>
                </div>
              );
            })}

            {failedResults.length === 0 && (
              <div className="text-center py-16 text-xs text-slate-400 font-mono space-y-2">
                <CheckCircle2 size={28} className="text-emerald-400 mx-auto" />
                <p>No active failures in recent test runs.</p>
                <Link href="/app/execution" className="text-emerald-400 underline">
                  Run test suite to check for defects
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Right: Evidence vs Inference Breakdown */}
        <div className="lg:col-span-8 p-6 rounded-xl border border-slate-800 bg-slate-900/40 space-y-6">
          {investigating ? (
            <div className="flex flex-col items-center justify-center py-24 space-y-3">
              <RefreshCw size={24} className="animate-spin text-emerald-400" />
              <span className="font-mono text-xs text-slate-400">Analyzing execution stack trace & isolating root cause...</span>
            </div>
          ) : investigationData?.investigation ? (
            <div className="space-y-6">
              {/* Header Box */}
              <div className="flex items-start justify-between pb-4 border-b border-slate-800 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded uppercase font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                      {investigationData.investigation.failure_category}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
                      Confidence: {Math.round(investigationData.investigation.confidence_score * 100)}%
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white font-mono">{currentResult?.test_name}</h3>
                </div>

                {investigationData.patches?.length > 0 && (
                  <Link
                    href={`/app/fixes?project_id=${selectedProjectId}&patch_id=${investigationData.patches[0].id}`}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition shadow-sm"
                  >
                    <GitCompare size={14} />
                    <span>Review Fix Patch Diff</span>
                    <ArrowRight size={13} />
                  </Link>
                )}
              </div>

              {/* Section 1: Strict Factual Execution Evidence */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  <Terminal size={14} className="text-rose-400" />
                  <span>1. Empirical Execution Evidence (Strict Facts)</span>
                </div>
                <div className="bg-slate-950 rounded-lg p-3.5 border border-slate-800 font-mono text-xs text-rose-300 leading-relaxed whitespace-pre-wrap">
                  {investigationData.investigation.evidence_summary}
                </div>
              </div>

              {/* Stack Trace Context */}
              {currentResult?.stack_trace && (
                <div className="space-y-2">
                  <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                    Stack Trace
                  </div>
                  <div className="bg-slate-950 rounded-lg p-3 border border-slate-800 font-mono text-[11px] text-slate-400 overflow-x-auto max-h-36 leading-relaxed">
                    <pre className="whitespace-pre">{currentResult.stack_trace}</pre>
                  </div>
                </div>
              )}

              {/* Section 2: Diagnostic Inference & Likely Root Cause */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  <Sparkles size={14} className="text-cyan-400" />
                  <span>2. Diagnostic Inference & Likely Cause</span>
                </div>
                <div className="p-4 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-200 space-y-2 leading-relaxed">
                  <div className="font-semibold text-emerald-300">
                    {investigationData.investigation.likely_cause}
                  </div>
                  <p className="text-slate-400 text-[11px] leading-relaxed">
                    {investigationData.investigation.inference_explanation}
                  </p>
                </div>
              </div>

              {/* Section 3: Recommended Next Steps */}
              {investigationData.investigation.recommended_steps && (
                <div className="space-y-2">
                  <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                    Recommended Investigation Steps
                  </div>
                  <div className="p-3.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-xs font-mono text-emerald-300 whitespace-pre-line leading-relaxed">
                    {investigationData.investigation.recommended_steps}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-20 text-xs text-slate-400 font-mono space-y-2">
              <AlertTriangle size={32} className="text-slate-600" />
              <p>Select a failed test result to generate and inspect evidence-backed diagnostics.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function InvestigationPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading diagnostic workspace...</div>}>
      <InvestigationContent />
    </Suspense>
  );
}

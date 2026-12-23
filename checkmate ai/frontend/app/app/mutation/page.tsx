"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Dna,
  RefreshCw,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  FileCode2,
  Flame,
  ShieldCheck,
  Layers,
  ArrowRight
} from "lucide-react";
import { api } from "@/lib/api";

function MutationContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [mutationRuns, setMutationRuns] = useState<any[]>([]);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadMutationRuns(selectedProjectId);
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

  const loadMutationRuns = async (projId: string) => {
    try {
      const data = await api.getMutationRuns(projId);
      setMutationRuns(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleRunMutation = async () => {
    if (!selectedProjectId) return;
    setRunning(true);
    try {
      await api.runMutation(selectedProjectId, 5);
      await loadMutationRuns(selectedProjectId);
    } catch (e: any) {
      alert("Mutation run failed: " + e.message);
    } finally {
      setRunning(false);
    }
  };

  const latestRun = mutationRuns[0];
  const mutantsList = latestRun?.mutants_detail_json ? JSON.parse(latestRun.mutants_detail_json) : [];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Mutation Testing Engine</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Evaluate test quality by introducing synthetic faults into AST nodes and measuring killed mutants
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
            onClick={handleRunMutation}
            disabled={running || !selectedProjectId}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow-sm disabled:opacity-50"
          >
            <Dna size={14} className={running ? "animate-spin" : ""} />
            <span>{running ? "Mutating AST & Testing..." : "Run Mutation Analysis"}</span>
          </button>
        </div>
      </div>

      {latestRun ? (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 font-mono">
            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Mutation Score</span>
              <div className="text-3xl font-bold text-emerald-400">{latestRun.mutation_score}%</div>
              <div className="text-[11px] text-slate-400">
                Formula: (Killed / Total) * 100
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Mutants Killed</span>
              <div className="text-3xl font-bold text-emerald-400">{latestRun.killed_mutants}</div>
              <div className="text-[11px] text-slate-400">Tests detected fault</div>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Mutants Survived</span>
              <div className="text-3xl font-bold text-amber-400">{latestRun.survived_mutants}</div>
              <div className="text-[11px] text-slate-400">Test assertion blindspot</div>
            </div>

            <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-2">
              <span className="text-[10px] text-slate-400 uppercase font-bold">Total Evaluated</span>
              <div className="text-3xl font-bold text-white">{latestRun.total_mutants}</div>
              <div className="text-[11px] text-slate-400">AOR, ROR & LCR operators</div>
            </div>
          </div>

          {/* Educational Callout */}
          <div className="p-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-xs font-mono text-indigo-300 leading-relaxed flex items-start gap-3">
            <Dna size={18} className="shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Why Mutation Score Matters More Than Raw Line Coverage:</span> A line of code can be executed by a test, but if the test contains weak or missing assertions, an intentional bug will go unnoticed. Mutation testing actively inverts arithmetic and relational operators. If the test suite fails, the mutant was <strong>Killed</strong> (strong test). If tests pass despite the bug, the mutant <strong>Survived</strong> (weak test).
            </div>
          </div>

          {/* Mutants Breakdown Table */}
          <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/40 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 font-mono text-xs">
              <span className="text-slate-300 font-bold uppercase">Mutants Detail Inspection</span>
              <span className="text-slate-500">Evaluated in Temporary Subprocess</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800 bg-slate-950/60">
                    <th className="py-2.5 px-3 font-medium">Outcome</th>
                    <th className="py-2.5 px-3 font-medium">Target Location</th>
                    <th className="py-2.5 px-3 font-medium">Operator</th>
                    <th className="py-2.5 px-3 font-medium">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {mutantsList.map((m: any, idx: number) => {
                    const isKilled = m.status === "killed" || m.status === "timeout";
                    return (
                      <tr key={idx} className="hover:bg-slate-800/30 transition">
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              isKilled
                                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                            }`}
                          >
                            {m.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-white">
                          {m.file_path}:L{m.line_number}
                        </td>
                        <td className="py-2.5 px-3 text-cyan-300">{m.operator}</td>
                        <td className="py-2.5 px-3 text-slate-400">{m.description}</td>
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
          <Dna size={36} className="text-slate-600 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-300">No Mutation Run Recorded</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Run mutation analysis to generate intentional faults and evaluate test assertion strength.
          </p>
          <button
            onClick={handleRunMutation}
            disabled={running}
            className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 transition"
          >
            {running ? "Mutating..." : "Start Mutation Testing"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function MutationPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading mutation analysis...</div>}>
      <MutationContent />
    </Suspense>
  );
}

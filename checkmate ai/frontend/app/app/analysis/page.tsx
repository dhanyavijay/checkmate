"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  FileCode2,
  AlertTriangle,
  ShieldAlert,
  Bug,
  Sparkles,
  PlayCircle,
  RefreshCw,
  Search,
  ExternalLink,
  Code2,
  CheckCircle2,
  Layers,
  ArrowRight
} from "lucide-react";
import { api } from "@/lib/api";

function AnalysisContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [findings, setFindings] = useState<any[]>([]);
  const [selectedFinding, setSelectedFinding] = useState<any | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadFindings(selectedProjectId);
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

  const loadFindings = async (projId: string) => {
    setLoading(true);
    try {
      const data = await api.getFindings(projId);
      setFindings(data);
      if (data.length > 0) {
        setSelectedFinding(data[0]);
      } else {
        setSelectedFinding(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleRunAnalysis = async () => {
    if (!selectedProjectId) return;
    setAnalyzing(true);
    try {
      await api.runAnalysis(selectedProjectId);
      await loadFindings(selectedProjectId);
    } catch (e: any) {
      alert("Analysis failed: " + e.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const filteredFindings = findings.filter((f) => {
    const matchesSev = severityFilter === "all" || f.severity.toLowerCase() === severityFilter.toLowerCase();
    const matchesSearch =
      f.title.toLowerCase().includes(search.toLowerCase()) ||
      f.file_path.toLowerCase().includes(search.toLowerCase()) ||
      f.rule_id?.toLowerCase().includes(search.toLowerCase());
    return matchesSev && matchesSearch;
  });

  const criticalCount = findings.filter((f) => f.severity === "critical").length;
  const highCount = findings.filter((f) => f.severity === "high").length;
  const mediumCount = findings.filter((f) => f.severity === "medium").length;
  const lowCount = findings.filter((f) => f.severity === "low").length;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">AST Code Analysis & Risk Discovery</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Static AST inspection for syntax errors, boundary flaws, hardcoded credentials, and SQL vulnerabilities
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
            onClick={handleRunAnalysis}
            disabled={analyzing || !selectedProjectId}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow-sm disabled:opacity-50"
          >
            <RefreshCw size={14} className={analyzing ? "animate-spin" : ""} />
            <span>{analyzing ? "Parsing AST..." : "Run AST Analysis"}</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <button
          onClick={() => setSeverityFilter("all")}
          className={`p-3.5 rounded-xl border text-left font-mono transition ${
            severityFilter === "all" ? "border-slate-500 bg-slate-800/60" : "border-slate-800 bg-slate-900/40"
          }`}
        >
          <div className="text-[10px] uppercase text-slate-400 font-semibold">Total Findings</div>
          <div className="text-2xl font-bold text-white mt-1">{findings.length}</div>
        </button>

        <button
          onClick={() => setSeverityFilter("critical")}
          className={`p-3.5 rounded-xl border text-left font-mono transition ${
            severityFilter === "critical" ? "border-rose-500 bg-rose-500/10" : "border-slate-800 bg-slate-900/40"
          }`}
        >
          <div className="text-[10px] uppercase text-rose-400 font-semibold flex items-center justify-between">
            <span>Critical Risks</span>
            <ShieldAlert size={13} />
          </div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{criticalCount}</div>
        </button>

        <button
          onClick={() => setSeverityFilter("high")}
          className={`p-3.5 rounded-xl border text-left font-mono transition ${
            severityFilter === "high" ? "border-amber-500 bg-amber-500/10" : "border-slate-800 bg-slate-900/40"
          }`}
        >
          <div className="text-[10px] uppercase text-amber-400 font-semibold flex items-center justify-between">
            <span>High Severity</span>
            <AlertTriangle size={13} />
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{highCount}</div>
        </button>

        <button
          onClick={() => setSeverityFilter("medium")}
          className={`p-3.5 rounded-xl border text-left font-mono transition ${
            severityFilter === "medium" ? "border-cyan-500 bg-cyan-500/10" : "border-slate-800 bg-slate-900/40"
          }`}
        >
          <div className="text-[10px] uppercase text-cyan-400 font-semibold">Medium & Boundary</div>
          <div className="text-2xl font-bold text-cyan-400 mt-1">{mediumCount}</div>
        </button>
      </div>

      {/* Main Workspace Split: Findings List + Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[500px]">
        {/* Left: Findings List */}
        <div className="lg:col-span-5 p-4 rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col space-y-3">
          {/* Search bar */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search findings by rule or file..."
              className="w-full bg-slate-950/80 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* List items */}
          <div className="flex-1 overflow-y-auto space-y-2 max-h-[550px] pr-1">
            {filteredFindings.map((f) => {
              const isSelected = selectedFinding?.id === f.id;
              const isCrit = f.severity === "critical";
              const isHigh = f.severity === "high";

              return (
                <div
                  key={f.id}
                  onClick={() => setSelectedFinding(f)}
                  className={`p-3 rounded-lg border text-xs cursor-pointer transition ${
                    isSelected
                      ? "border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_15px_rgba(16,185,129,0.1)]"
                      : "border-slate-800/80 bg-slate-950/40 hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                        isCrit
                          ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                          : isHigh
                          ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                          : "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                      }`}
                    >
                      {f.severity}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      Line {f.line_number || "—"}
                    </span>
                  </div>

                  <div className="font-semibold text-slate-200 line-clamp-1">{f.title}</div>
                  <div className="font-mono text-[10px] text-slate-400 truncate mt-1">
                    {f.file_path}
                  </div>
                </div>
              );
            })}

            {filteredFindings.length === 0 && (
              <div className="text-center py-16 text-xs text-slate-400 font-mono">
                No findings match the active criteria. Click &quot;Run AST Analysis&quot; to scan.
              </div>
            )}
          </div>
        </div>

        {/* Right: Detailed Finding Inspector */}
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-800 bg-slate-900/40 space-y-5">
          {selectedFinding ? (
            <div className="space-y-5">
              {/* Finding Title & Badges */}
              <div className="space-y-2 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded uppercase ${
                      selectedFinding.severity === "critical"
                        ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                        : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                    }`}
                  >
                    {selectedFinding.severity}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    Static Analysis Confirmed (AST)
                  </span>
                  <span className="font-mono text-xs text-slate-400 ml-auto">
                    Rule ID: {selectedFinding.rule_id}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-white">{selectedFinding.title}</h3>
                <div className="font-mono text-xs text-slate-400 flex items-center gap-2">
                  <FileCode2 size={13} className="text-emerald-400" />
                  <span>
                    {selectedFinding.file_path}:{selectedFinding.line_number}
                  </span>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  Defect Description
                </div>
                <p className="text-xs text-slate-300 leading-relaxed font-light">
                  {selectedFinding.description}
                </p>
              </div>

              {/* Code Snippet with Highlight */}
              {selectedFinding.code_snippet && (
                <div className="space-y-1.5">
                  <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                    Source Code Context
                  </div>
                  <div className="bg-slate-950 rounded-lg p-3.5 border border-slate-800 font-mono text-xs text-emerald-300 overflow-x-auto leading-relaxed">
                    <pre className="whitespace-pre">{selectedFinding.code_snippet}</pre>
                  </div>
                </div>
              )}

              {/* Empirical Evidence */}
              <div className="space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  AST Evidence
                </div>
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs font-mono text-slate-300">
                  {selectedFinding.evidence}
                </div>
              </div>

              {/* Suggested Fix Strategy */}
              <div className="space-y-1.5">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  Remediation Strategy
                </div>
                <div className="p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-xs text-emerald-300 leading-relaxed">
                  {selectedFinding.suggested_fix_strategy}
                </div>
              </div>

              {/* Action Button */}
              <div className="pt-2 flex justify-end">
                <Link
                  href={`/app/test-generation?project_id=${selectedProjectId}&target_file=${encodeURIComponent(
                    selectedFinding.file_path
                  )}`}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition shadow-sm"
                >
                  <Sparkles size={14} />
                  <span>Generate Targeted Test in Studio</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-20 text-xs text-slate-400 font-mono space-y-2">
              <FileCode2 size={32} className="text-slate-600" />
              <p>Select a finding from the left panel to inspect code context and remediation strategy.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AnalysisPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading analysis workspace...</div>}>
      <AnalysisContent />
    </Suspense>
  );
}

"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Terminal,
  PlayCircle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Plus,
  ShieldCheck,
  Clock,
  Layers,
  ArrowRight,
  Code2,
  UploadCloud
} from "lucide-react";
import { api } from "@/lib/api";

function ApiTestingContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [specs, setSpecs] = useState<any[]>([]);
  const [selectedSpecId, setSelectedSpecId] = useState<string>("");
  const [cases, setCases] = useState<any[]>([]);
  const [selectedCase, setSelectedCase] = useState<any | null>(null);
  const [executionResult, setExecutionResult] = useState<any | null>(null);
  const [executing, setExecuting] = useState(false);
  const [executingAll, setExecutingAll] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTitle, setImportTitle] = useState("");
  const [importContent, setImportContent] = useState("");

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadSpecs(selectedProjectId);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    if (selectedSpecId) {
      loadCases(selectedSpecId);
    }
  }, [selectedSpecId]);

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

  const loadSpecs = async (projId: string) => {
    try {
      const list = await api.getApiSpecs(projId);
      setSpecs(list);
      if (list.length > 0) {
        setSelectedSpecId(list[0].id);
      } else {
        setSelectedSpecId("");
        setCases([]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadCases = async (specId: string) => {
    try {
      const list = await api.getApiCases(specId);
      setCases(list);
      if (list.length > 0 && !selectedCase) {
        setSelectedCase(list[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleExecuteCase = async (caseId: string) => {
    setExecuting(true);
    setExecutionResult(null);
    try {
      const res = await api.executeApiTest(caseId);
      setExecutionResult(res);
      await loadCases(selectedSpecId);
    } catch (e: any) {
      alert("API request execution failed: " + e.message);
    } finally {
      setExecuting(false);
    }
  };

  const handleExecuteAll = async () => {
    if (!selectedSpecId) return;
    setExecutingAll(true);
    try {
      await api.executeAllApiTests(selectedSpecId);
      await loadCases(selectedSpecId);
      if (selectedCase) {
        // reload current case result
        const updatedCases = await api.getApiCases(selectedSpecId);
        const match = updatedCases.find((c: any) => c.id === selectedCase.id);
        if (match) setSelectedCase(match);
      }
    } catch (e: any) {
      alert("Batch execution failed: " + e.message);
    } finally {
      setExecutingAll(false);
    }
  };

  const handleImportSpec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importTitle || !importContent) return;

    try {
      await api.importApiSpec({
        project_id: selectedProjectId,
        title: importTitle,
        spec_content: importContent
      });
      setShowImportModal(false);
      setImportTitle("");
      setImportContent("");
      await loadSpecs(selectedProjectId);
    } catch (e: any) {
      alert("Failed to import spec: " + e.message);
    }
  };

  const getMethodBadge = (method: string) => {
    const m = method.toUpperCase();
    if (m === "GET") return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    if (m === "POST") return "bg-blue-500/15 text-blue-400 border-blue-500/30";
    if (m === "PUT" || m === "PATCH") return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    return "bg-rose-500/15 text-rose-400 border-rose-500/30";
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">API Testing Workspace</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            OpenAPI 3.0 specification testing • SSRF protection & automated assertion verification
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
            onClick={() => setShowImportModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-mono text-slate-300 transition"
          >
            <UploadCloud size={14} />
            <span>Import Spec</span>
          </button>

          <button
            onClick={handleExecuteAll}
            disabled={executingAll || cases.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow-sm disabled:opacity-50"
          >
            <PlayCircle size={14} className={executingAll ? "animate-spin" : ""} />
            <span>{executingAll ? "Running Suite..." : "Run All API Tests"}</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Endpoint Cases List + Request / Response Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[550px]">
        {/* Left: API Test Cases List */}
        <div className="lg:col-span-5 p-4 rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs font-mono">
            <span className="text-slate-400 font-semibold uppercase">Discovered Endpoints ({cases.length})</span>
            <div className="flex items-center gap-1 text-[11px] text-emerald-400">
              <ShieldCheck size={12} />
              <span>SSRF Guarded</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[580px] pr-1">
            {cases.map((c) => {
              const isSelected = selectedCase?.id === c.id;
              const isPassed = c.last_status === "passed";
              const isFailed = c.last_status === "failed";

              return (
                <div
                  key={c.id}
                  onClick={() => {
                    setSelectedCase(c);
                    setExecutionResult(null);
                  }}
                  className={`p-3 rounded-lg border text-xs cursor-pointer font-mono transition ${
                    isSelected
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-slate-800/80 bg-slate-950/40 hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase border ${getMethodBadge(c.method)}`}>
                        {c.method}
                      </span>
                      <span className="text-[10px] text-slate-500 uppercase">{c.category}</span>
                    </div>
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded uppercase font-bold ${
                        isPassed
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : isFailed
                          ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {c.last_status}
                    </span>
                  </div>

                  <div className="font-bold text-slate-200 truncate">{c.endpoint}</div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{c.name}</div>
                </div>
              );
            })}

            {cases.length === 0 && (
              <div className="text-center py-16 text-xs text-slate-400 font-mono space-y-2">
                <Terminal size={28} className="text-slate-600 mx-auto" />
                <p>No API test cases found for this project.</p>
                <button onClick={() => setShowImportModal(true)} className="text-emerald-400 underline">
                  Import OpenAPI Specification
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Request & Response Workbench */}
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-800 bg-slate-900/40 space-y-5">
          {selectedCase ? (
            <div className="space-y-5">
              {/* Request Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-3">
                <div className="flex items-center gap-2 font-mono">
                  <span className={`text-xs px-2.5 py-1 rounded font-bold uppercase border ${getMethodBadge(selectedCase.method)}`}>
                    {selectedCase.method}
                  </span>
                  <span className="text-sm font-bold text-white">{selectedCase.endpoint}</span>
                </div>

                <button
                  onClick={() => handleExecuteCase(selectedCase.id)}
                  disabled={executing}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition shadow-sm disabled:opacity-50"
                >
                  <PlayCircle size={14} className={executing ? "animate-spin" : ""} />
                  <span>{executing ? "Dispatching..." : "Send Request"}</span>
                </button>
              </div>

              {/* Request Body & Expected Assertions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div className="space-y-1.5">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Request Payload</span>
                  <div className="bg-slate-950 rounded-lg p-3 border border-slate-800 text-[11px] text-slate-300 max-h-40 overflow-y-auto">
                    <pre className="whitespace-pre">{selectedCase.request_body || "No body (GET/Query request)"}</pre>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Expected Assertions</span>
                  <div className="bg-slate-950 rounded-lg p-3 border border-slate-800 text-[11px] text-slate-300 max-h-40 overflow-y-auto">
                    <pre className="whitespace-pre">{selectedCase.assertions_json || "Status code == 200"}</pre>
                  </div>
                </div>
              </div>

              {/* Live Response Panel */}
              <div className="space-y-2 pt-2 border-t border-slate-800 font-mono">
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase text-slate-400 font-bold">Execution Response</span>
                  {executionResult && (
                    <div className="flex items-center gap-3">
                      <span className="text-emerald-400 flex items-center gap-1">
                        <Clock size={12} />
                        {executionResult.response_time_ms}ms
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          executionResult.status_code >= 200 && executionResult.status_code < 300
                            ? "bg-emerald-500/20 text-emerald-400"
                            : "bg-rose-500/20 text-rose-400"
                        }`}
                      >
                        HTTP {executionResult.status_code || "ERR"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="bg-slate-950 rounded-lg p-3.5 border border-slate-800 text-xs text-slate-200 overflow-x-auto max-h-56 leading-relaxed">
                  {executionResult ? (
                    <pre className="whitespace-pre">
                      {executionResult.error_message || executionResult.response_body || "Empty body"}
                    </pre>
                  ) : (
                    <div className="text-slate-500 text-center py-10">
                      Click &quot;Send Request&quot; or &quot;Run All API Tests&quot; to inspect response telemetry.
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-20 text-xs text-slate-400 font-mono space-y-2">
              <Terminal size={32} className="text-slate-600" />
              <p>Select an API operation to test its request parameters and assertion responses.</p>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Import OpenAPI Spec */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 font-mono text-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white font-sans">Import OpenAPI / Swagger Spec</h3>

            <form onSubmit={handleImportSpec} className="space-y-4">
              <div className="space-y-1">
                <label className="text-slate-400">Specification Title *</label>
                <input
                  type="text"
                  required
                  value={importTitle}
                  onChange={(e) => setImportTitle(e.target.value)}
                  placeholder="e.g. Payments Gateway API v1"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400">OpenAPI 3.0 / Swagger JSON Content *</label>
                <textarea
                  required
                  value={importContent}
                  onChange={(e) => setImportContent(e.target.value)}
                  placeholder='{"openapi": "3.0.0", "paths": { ... }}'
                  rows={8}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white focus:outline-none focus:border-emerald-500 text-[11px]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition"
                >
                  Parse & Generate Tests
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ApiTestingPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading API testing workspace...</div>}>
      <ApiTestingContent />
    </Suspense>
  );
}

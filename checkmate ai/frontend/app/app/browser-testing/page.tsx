"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Globe2,
  PlayCircle,
  CheckCircle2,
  XCircle,
  Plus,
  RefreshCw,
  Clock,
  ShieldCheck,
  Layers,
  ArrowRight,
  Monitor
} from "lucide-react";
import { api } from "@/lib/api";

function BrowserTestingContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [selectedScenario, setSelectedScenario] = useState<any | null>(null);
  const [runResults, setRunResults] = useState<any[]>([]);
  const [running, setRunning] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // New Scenario form
  const [scenarioName, setScenarioName] = useState("");
  const [targetUrl, setTargetUrl] = useState("http://127.0.0.1:3000");
  const [browserType, setBrowserType] = useState("chromium");

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadScenarios(selectedProjectId);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    if (selectedScenario) {
      loadResults(selectedScenario.id);
    }
  }, [selectedScenario]);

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

  const loadScenarios = async (projId: string) => {
    try {
      const list = await api.getBrowserScenarios(projId);
      setScenarios(list);
      if (list.length > 0) {
        setSelectedScenario(list[0]);
      } else {
        setSelectedScenario(null);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadResults = async (scenarioId: string) => {
    try {
      const data = await api.getScenarioResults(scenarioId);
      setRunResults(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenarioName.trim() || !targetUrl.trim()) return;

    try {
      const newScenario = await api.createBrowserScenario({
        project_id: selectedProjectId,
        name: scenarioName.trim(),
        target_url: targetUrl.trim(),
        browser: browserType,
        steps: [
          { action: "goto", value: targetUrl.trim() },
          { action: "assert_text", value: "Checkmate" }
        ]
      });
      setShowCreateModal(false);
      setScenarioName("");
      await loadScenarios(selectedProjectId);
      setSelectedScenario(newScenario);
    } catch (e: any) {
      alert("Failed to create scenario: " + e.message);
    }
  };

  const handleExecuteScenario = async (scenarioId: string) => {
    setRunning(true);
    try {
      await api.executeBrowserScenario(scenarioId);
      await loadScenarios(selectedProjectId);
      await loadResults(scenarioId);
    } catch (e: any) {
      alert("Browser test run failed: " + e.message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Browser Testing Workspace</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Playwright automated web UI workflows • Navigation, interaction, and visual assertions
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
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-mono text-slate-300 transition"
          >
            <Plus size={14} />
            <span>New Scenario</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Scenarios List + Execution Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[550px]">
        {/* Left: Scenarios List */}
        <div className="lg:col-span-5 p-4 rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs font-mono">
            <span className="text-slate-400 font-semibold uppercase">Scenarios ({scenarios.length})</span>
            <div className="flex items-center gap-1 text-[11px] text-emerald-400">
              <ShieldCheck size={12} />
              <span>SSRF Protected</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[580px] pr-1">
            {scenarios.map((sc) => {
              const isSelected = selectedScenario?.id === sc.id;
              const isPassed = sc.last_run_status === "passed";
              const isFailed = sc.last_run_status === "failed";

              return (
                <div
                  key={sc.id}
                  onClick={() => setSelectedScenario(sc)}
                  className={`p-3 rounded-lg border text-xs cursor-pointer font-mono transition ${
                    isSelected
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-slate-800/80 bg-slate-950/40 hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] px-2 py-0.5 rounded font-bold uppercase bg-slate-800 text-indigo-300 border border-indigo-500/30">
                      {sc.browser}
                    </span>
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded uppercase font-bold ${
                        isPassed
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : isFailed
                          ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {sc.last_run_status}
                    </span>
                  </div>

                  <div className="font-bold text-slate-200">{sc.name}</div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{sc.target_url}</div>
                </div>
              );
            })}

            {scenarios.length === 0 && (
              <div className="text-center py-16 text-xs text-slate-400 font-mono space-y-2">
                <Globe2 size={28} className="text-slate-600 mx-auto" />
                <p>No browser scenarios configured.</p>
                <button onClick={() => setShowCreateModal(true)} className="text-emerald-400 underline">
                  Create Web UI Scenario
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Workbench */}
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-800 bg-slate-900/40 space-y-5">
          {selectedScenario ? (
            <div className="space-y-5">
              {/* Top Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-3">
                <div>
                  <h3 className="text-base font-bold text-white font-mono">{selectedScenario.name}</h3>
                  <div className="font-mono text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                    <Monitor size={12} className="text-emerald-400" />
                    <span>
                      {selectedScenario.browser} • {selectedScenario.viewport_width}x{selectedScenario.viewport_height}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => handleExecuteScenario(selectedScenario.id)}
                  disabled={running}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition shadow-sm disabled:opacity-50"
                >
                  <PlayCircle size={14} className={running ? "animate-spin" : ""} />
                  <span>{running ? "Running Playwright..." : "Run Browser Test"}</span>
                </button>
              </div>

              {/* Target & Steps Spec */}
              <div className="space-y-2 font-mono text-xs">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Target URL</span>
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                  {selectedScenario.target_url}
                </div>

                <span className="text-[10px] text-slate-400 uppercase font-bold block pt-2">Automation Steps</span>
                <div className="bg-slate-950 rounded-lg p-3 border border-slate-800 text-[11px] text-slate-300 max-h-36 overflow-y-auto">
                  <pre className="whitespace-pre">{selectedScenario.steps_json}</pre>
                </div>
              </div>

              {/* Step Logs / Run History */}
              <div className="space-y-2 pt-2 border-t border-slate-800 font-mono">
                <span className="uppercase text-slate-400 text-xs font-bold block">Execution Step History</span>
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {runResults.length > 0 ? (
                    runResults.map((r) => (
                      <div key={r.id} className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-200 font-bold">
                            Run #{r.id.slice(0, 8)} ({r.duration_ms}ms)
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              r.status === "passed"
                                ? "bg-emerald-500/20 text-emerald-400"
                                : r.status === "skipped"
                                ? "bg-amber-500/20 text-amber-400"
                                : "bg-rose-500/20 text-rose-400"
                            }`}
                          >
                            {r.status}
                          </span>
                        </div>
                        {r.error_message && (
                          <div className="text-[11px] text-amber-400 bg-amber-500/10 p-2 rounded border border-amber-500/20">
                            {r.error_message}
                          </div>
                        )}
                        {r.step_logs_json && (
                          <div className="text-[11px] text-slate-400 leading-relaxed max-h-24 overflow-y-auto">
                            <pre className="whitespace-pre">{r.step_logs_json}</pre>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-xs text-slate-500">
                      No run results recorded yet. Click &quot;Run Browser Test&quot;.
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-20 text-xs text-slate-400 font-mono space-y-2">
              <Globe2 size={32} className="text-slate-600" />
              <p>Select a browser scenario to configure steps and inspect Playwright execution logs.</p>
            </div>
          )}
        </div>
      </div>

      {/* Modal: Create Scenario */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 font-mono text-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white font-sans">New Browser Scenario</h3>

            <form onSubmit={handleCreateScenario} className="space-y-4">
              <div className="space-y-1">
                <label className="text-slate-400">Scenario Name *</label>
                <input
                  type="text"
                  required
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value)}
                  placeholder="e.g. Verify Landing Page Header"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400">Target Application URL *</label>
                <input
                  type="url"
                  required
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="http://127.0.0.1:3000"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-400">Browser Engine</label>
                <select
                  value={browserType}
                  onChange={(e) => setBrowserType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="chromium">Chromium</option>
                  <option value="firefox">Firefox</option>
                  <option value="webkit">WebKit (Safari)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition"
                >
                  Save Scenario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BrowserTestingPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading browser testing workspace...</div>}>
      <BrowserTestingContent />
    </Suspense>
  );
}

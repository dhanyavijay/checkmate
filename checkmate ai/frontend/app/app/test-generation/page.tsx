"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  FileCode2,
  CheckCircle2,
  XCircle,
  PlayCircle,
  RefreshCw,
  Eye,
  Edit3,
  Layers,
  ArrowRight,
  ShieldCheck,
  Cpu
} from "lucide-react";
import { api } from "@/lib/api";

function TestGenerationContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [sourceFiles, setSourceFiles] = useState<any[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>("");
  const [testCases, setTestCases] = useState<any[]>([]);
  const [selectedTest, setSelectedTest] = useState<any | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadProjectFiles(selectedProjectId);
      loadTestCases(selectedProjectId);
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

  const loadProjectFiles = async (projId: string) => {
    try {
      const tree = await api.getSourceTree(projId);
      const nonTests = tree.filter((f) => !f.is_test_file && f.file_path.endsWith(".py"));
      setSourceFiles(nonTests);

      const paramFile = searchParams.get("target_file");
      if (paramFile && nonTests.some((f) => f.file_path === paramFile)) {
        setSelectedFile(paramFile);
      } else if (nonTests.length > 0) {
        setSelectedFile(nonTests[0].file_path);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadTestCases = async (projId: string) => {
    try {
      const tests = await api.getTestCases(projId);
      setTestCases(tests);
      if (tests.length > 0 && !selectedTest) {
        setSelectedTest(tests[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleGeneratePlan = async () => {
    if (!selectedProjectId || !selectedFile) return;
    setIsGenerating(true);
    setActionMsg(null);
    try {
      const plan = await api.generatePlan(selectedProjectId, selectedFile);
      // Auto-save the synthesized test cases
      for (const item of plan.test_cases || []) {
        await api.createTestCase({
          project_id: selectedProjectId,
          title: item.title,
          test_type: item.test_type,
          target_file: selectedFile,
          target_symbol: item.target_symbol,
          preconditions: item.preconditions,
          input_data: item.input_data,
          steps_summary: item.steps_summary,
          expected_outcome: item.expected_outcome,
          test_code: item.test_code || `import pytest\nfrom ${selectedFile.replace(".py", "").replace("/", ".")} import ${item.target_symbol}\n\ndef ${item.title}():\n    # Preconditions: ${item.preconditions}\n    # Steps: ${item.steps_summary}\n    result = ${item.target_symbol}()\n    assert result is not None\n`
        });
      }
      setActionMsg(`Synthesized ${plan.test_cases?.length || 0} test cases via ${plan.engine}`);
      await loadTestCases(selectedProjectId);
    } catch (e: any) {
      setActionMsg("Failed to generate test plan: " + e.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleReview = async (testId: string, status: "accepted" | "rejected") => {
    try {
      const updated = await api.reviewTest(testId, status);
      setTestCases((prev) => prev.map((t) => (t.id === testId ? updated : t)));
      if (selectedTest?.id === testId) {
        setSelectedTest(updated);
      }
      setActionMsg(`Test marked as ${status.toUpperCase()}`);
    } catch (e: any) {
      alert("Review action failed: " + e.message);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Test Generation Studio</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Synthesize unit, boundary, negative, and security tests with local Ollama or deterministic QA heuristics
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

          <select
            value={selectedFile}
            onChange={(e) => setSelectedFile(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500 max-w-xs"
          >
            {sourceFiles.map((f) => (
              <option key={f.file_path} value={f.file_path}>
                {f.file_path}
              </option>
            ))}
          </select>

          <button
            onClick={handleGeneratePlan}
            disabled={isGenerating || !selectedFile}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow-sm disabled:opacity-50"
          >
            <Sparkles size={14} className={isGenerating ? "animate-spin" : ""} />
            <span>{isGenerating ? "Synthesizing Tests..." : "Generate Test Plan"}</span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono text-xs flex items-center justify-between">
          <span>{actionMsg}</span>
          <button onClick={() => setActionMsg(null)} className="text-slate-400 hover:text-white font-bold">
            ×
          </button>
        </div>
      )}

      {/* Main Split: Test Cases Table + Code Preview/Review */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[500px]">
        {/* Left: Test Cases List */}
        <div className="lg:col-span-5 p-4 rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs font-mono">
            <span className="text-slate-400 font-semibold uppercase">Generated Tests ({testCases.length})</span>
            <span className="text-slate-500 text-[11px]">Draft / Review State</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[550px] pr-1">
            {testCases.map((tc) => {
              const isSelected = selectedTest?.id === tc.id;
              const isAccepted = tc.review_status === "accepted";
              const isRejected = tc.review_status === "rejected";

              return (
                <div
                  key={tc.id}
                  onClick={() => setSelectedTest(tc)}
                  className={`p-3 rounded-lg border text-xs cursor-pointer transition ${
                    isSelected
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-slate-800/80 bg-slate-950/40 hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded uppercase font-bold bg-slate-800 text-cyan-300 border border-cyan-500/30">
                      {tc.test_type}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded uppercase font-bold ${
                        isAccepted
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : isRejected
                          ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                          : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                      }`}
                    >
                      {tc.review_status}
                    </span>
                  </div>

                  <div className="font-semibold text-slate-200 line-clamp-1">{tc.title}</div>
                  <div className="font-mono text-[10px] text-slate-400 truncate mt-1">
                    {tc.target_file}
                  </div>
                </div>
              );
            })}

            {testCases.length === 0 && (
              <div className="text-center py-16 text-xs text-slate-400 font-mono space-y-2">
                <Sparkles size={24} className="text-slate-600 mx-auto" />
                <p>No test cases generated yet.</p>
                <button
                  onClick={handleGeneratePlan}
                  className="text-emerald-400 underline"
                >
                  Click &quot;Generate Test Plan&quot; to synthesize tests
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Code Viewer & Review Actions */}
        <div className="lg:col-span-7 p-6 rounded-xl border border-slate-800 bg-slate-900/40 space-y-5">
          {selectedTest ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <h3 className="text-base font-bold text-white font-mono">{selectedTest.title}</h3>
                  <div className="font-mono text-xs text-slate-400 mt-0.5">
                    Target: {selectedTest.target_file} • Version {selectedTest.version}
                  </div>
                </div>

                {/* Review Controls */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleReview(selectedTest.id, "accepted")}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-medium transition"
                  >
                    <CheckCircle2 size={13} />
                    <span>Accept</span>
                  </button>
                  <button
                    onClick={() => handleReview(selectedTest.id, "rejected")}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-mono font-medium transition"
                  >
                    <XCircle size={13} />
                    <span>Reject</span>
                  </button>
                </div>
              </div>

              {/* Preconditions & Steps Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Preconditions</span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    {selectedTest.preconditions || "Standard domain type inputs."}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800/80">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Expected Outcome</span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    {selectedTest.expected_outcome || "Returns valid response or handles boundary without crashing."}
                  </p>
                </div>
              </div>

              {/* Executable Test Code Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="uppercase text-slate-400 font-bold">Synthesized Pytest Code</span>
                  <span className="text-slate-500 text-[11px]">Validated Syntax</span>
                </div>
                <div className="bg-slate-950 rounded-lg p-4 border border-slate-800 font-mono text-xs text-slate-200 overflow-x-auto max-h-72 leading-relaxed">
                  <pre className="whitespace-pre">{selectedTest.test_code}</pre>
                </div>
              </div>

              {/* Run button */}
              <div className="pt-2 flex justify-end">
                <Link
                  href={`/app/execution?project_id=${selectedProjectId}&target_test_id=${selectedTest.id}`}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition shadow-sm"
                >
                  <PlayCircle size={14} />
                  <span>Execute in Sandbox</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-20 text-xs text-slate-400 font-mono space-y-2">
              <Sparkles size={32} className="text-slate-600" />
              <p>Select a test case to review its assertions and executable pytest source.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TestGenerationPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading test studio...</div>}>
      <TestGenerationContent />
    </Suspense>
  );
}

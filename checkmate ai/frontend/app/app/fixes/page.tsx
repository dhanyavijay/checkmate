"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  GitCompare,
  CheckCircle2,
  XCircle,
  PlayCircle,
  RefreshCw,
  FileCode2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  SplitSquareVertical
} from "lucide-react";
import { api } from "@/lib/api";

function FixesContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [patches, setPatches] = useState<any[]>([]);
  const [selectedPatch, setSelectedPatch] = useState<any | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyOutcome, setVerifyOutcome] = useState<any | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadPatches(selectedProjectId);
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
    }
  };

  const loadPatches = async (projId: string) => {
    try {
      const list = await api.getFixes(projId);
      setPatches(list);

      const paramPatchId = searchParams.get("patch_id");
      if (paramPatchId) {
        const found = list.find((p) => p.id === paramPatchId);
        if (found) setSelectedPatch(found);
      } else if (list.length > 0 && !selectedPatch) {
        setSelectedPatch(list[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleAccept = async (id: string) => {
    try {
      const updated = await api.acceptFix(id);
      setPatches((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setSelectedPatch(updated);
      setActionMsg("Patch marked as ACCEPTED by engineer.");
    } catch (e: any) {
      alert("Failed to accept patch: " + e.message);
    }
  };

  const handleReject = async (id: string) => {
    try {
      const updated = await api.rejectFix(id);
      setPatches((prev) => prev.map((p) => (p.id === id ? updated : p)));
      setSelectedPatch(updated);
      setActionMsg("Patch marked as REJECTED.");
    } catch (e: any) {
      alert("Failed to reject patch: " + e.message);
    }
  };

  const handleApplyAndVerify = async (id: string) => {
    setVerifying(true);
    setVerifyOutcome(null);
    setActionMsg(null);
    try {
      const res = await api.applyAndVerifyFix(id);
      setVerifyOutcome(res);
      await loadPatches(selectedProjectId);
      setActionMsg(
        res.verification_passed
          ? "Patch successfully applied to source and verified passing in sandbox!"
          : "Patch applied, but verification test failed. Check test outcomes."
      );
    } catch (e: any) {
      alert("Verification failed: " + e.message);
    } finally {
      setVerifying(false);
    }
  };

  // Render unified diff with color-coded syntax
  const renderDiff = (diffText: string) => {
    if (!diffText) return null;
    const lines = diffText.split("\n");
    return lines.map((line, idx) => {
      let lineStyle = "text-slate-300";
      let bgStyle = "bg-transparent";

      if (line.startsWith("+") && !line.startsWith("+++")) {
        lineStyle = "text-emerald-400 font-semibold";
        bgStyle = "bg-emerald-500/10";
      } else if (line.startsWith("-") && !line.startsWith("---")) {
        lineStyle = "text-rose-400 line-through opacity-80";
        bgStyle = "bg-rose-500/10";
      } else if (line.startsWith("@")) {
        lineStyle = "text-cyan-400 font-bold";
        bgStyle = "bg-cyan-500/10";
      }

      return (
        <div key={idx} className={`px-2 py-0.5 leading-relaxed font-mono text-xs ${lineStyle} ${bgStyle}`}>
          {line || " "}
        </div>
      );
    });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">Fix Review Workspace</h2>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Controlled patch review • Side-by-side unified diffs & sandbox verification re-testing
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

      {actionMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono text-xs flex items-center justify-between">
          <span>{actionMsg}</span>
          <button onClick={() => setActionMsg(null)} className="text-slate-400 hover:text-white font-bold">
            ×
          </button>
        </div>
      )}

      {/* Main Split: Patches List + Diff Review & Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[550px]">
        {/* Left: Patches List */}
        <div className="lg:col-span-4 p-4 rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs font-mono">
            <span className="text-slate-400 font-semibold uppercase">Candidate Patches ({patches.length})</span>
            <span className="text-slate-500 text-[11px]">Audit Control</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 max-h-[580px] pr-1">
            {patches.map((p) => {
              const isSelected = selectedPatch?.id === p.id;
              const isVerified = p.review_status === "verified";
              const isAccepted = p.review_status === "accepted";
              const isRejected = p.review_status === "rejected";

              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedPatch(p)}
                  className={`p-3 rounded-lg border text-xs cursor-pointer font-mono transition ${
                    isSelected
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-slate-800/80 bg-slate-950/40 hover:bg-slate-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-white truncate max-w-[150px]">{p.file_path}</span>
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded uppercase font-bold ${
                        isVerified
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : isAccepted
                          ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                          : isRejected
                          ? "bg-rose-500/20 text-rose-400 border border-rose-500/30"
                          : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                      }`}
                    >
                      {p.review_status}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                    {p.rationale}
                  </p>
                </div>
              );
            })}

            {patches.length === 0 && (
              <div className="text-center py-16 text-xs text-slate-400 font-mono space-y-2">
                <GitCompare size={28} className="text-slate-600 mx-auto" />
                <p>No suggested fixes generated yet.</p>
                <Link href="/app/investigation" className="text-emerald-400 underline">
                  Investigate a failed test to produce a fix
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Right: Unified Diff Viewer & Verify Controls */}
        <div className="lg:col-span-8 p-6 rounded-xl border border-slate-800 bg-slate-900/40 space-y-5">
          {selectedPatch ? (
            <div className="space-y-5">
              {/* Top Details & Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white font-mono">{selectedPatch.file_path}</h3>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded uppercase font-bold ${
                        selectedPatch.review_status === "verified"
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                      }`}
                    >
                      {selectedPatch.review_status}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-slate-400 mt-1">
                    Patch ID: #{selectedPatch.id.slice(0, 8)} • Stored in PostgreSQL
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleAccept(selectedPatch.id)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-medium transition"
                  >
                    Accept
                  </button>
                  <button
                    onClick={() => handleReject(selectedPatch.id)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 text-slate-400 text-xs font-mono font-medium transition"
                  >
                    Reject
                  </button>
                  <button
                    onClick={() => handleApplyAndVerify(selectedPatch.id)}
                    disabled={verifying}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition shadow-sm disabled:opacity-50"
                  >
                    <PlayCircle size={14} className={verifying ? "animate-spin" : ""} />
                    <span>{verifying ? "Verifying in Sandbox..." : "Apply & Verify with Test"}</span>
                  </button>
                </div>
              </div>

              {/* Verification Outcome Banner if applicable */}
              {verifyOutcome && (
                <div
                  className={`p-4 rounded-xl border text-xs font-mono ${
                    verifyOutcome.verification_passed
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                  }`}
                >
                  <div className="font-bold flex items-center gap-2">
                    {verifyOutcome.verification_passed ? (
                      <CheckCircle2 size={16} className="text-emerald-400" />
                    ) : (
                      <XCircle size={16} className="text-rose-400" />
                    )}
                    <span>
                      {verifyOutcome.verification_passed
                        ? "VERIFICATION CONFIRMED: Patch re-tested and passed in isolated sandbox!"
                        : "VERIFICATION FAILED: Re-test failed in sandbox."}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Run #{verifyOutcome.test_run_id?.slice(0, 8)} • Passed: {verifyOutcome.passed_tests} • Failed: {verifyOutcome.failed_tests}
                  </div>
                </div>
              )}

              {/* Rationale & Risk Assessment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Fix Rationale</span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    {selectedPatch.rationale}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Risk Evaluation</span>
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    {selectedPatch.potential_risks || "Low risk. Localized change."}
                  </p>
                </div>
              </div>

              {/* Unified Diff Box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="uppercase text-slate-400 font-bold flex items-center gap-1.5">
                    <SplitSquareVertical size={14} className="text-emerald-400" />
                    <span>Unified Git Diff Preview</span>
                  </span>
                  <span className="text-slate-500 text-[11px]">Green = Added / Red = Removed</span>
                </div>
                <div className="bg-slate-950 rounded-lg p-3 border border-slate-800 overflow-x-auto max-h-72">
                  {renderDiff(selectedPatch.unified_diff)}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-20 text-xs text-slate-400 font-mono space-y-2">
              <GitCompare size={32} className="text-slate-600" />
              <p>Select a candidate patch to inspect its unified diff and trigger verification re-tests.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function FixesPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-slate-400">Loading fix review workspace...</div>}>
      <FixesContent />
    </Suspense>
  );
}

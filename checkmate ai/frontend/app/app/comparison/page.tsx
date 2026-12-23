"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  GitCompare,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  AlertOctagon,
  CheckCircle2,
  XCircle,
  Clock,
  Play,
  RotateCcw,
  Sparkles,
  Layers,
  History,
} from "lucide-react";

export default function RunComparisonPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [testRuns, setTestRuns] = useState<any[]>([]);
  const [baselineRunId, setBaselineRunId] = useState<string>("");
  const [comparisonRunId, setComparisonRunId] = useState<string>("");
  const [comparisonResult, setComparisonResult] = useState<any>(null);
  const [historicalComparisons, setHistoricalComparisons] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [comparing, setComparing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadProjectRuns(selectedProjectId);
    }
  }, [selectedProjectId]);

  const loadProjects = async () => {
    try {
      const data = await api.getProjects();
      setProjects(data);
      if (data.length > 0) {
        setSelectedProjectId(data[0].id);
      } else {
        setLoading(false);
      }
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  const loadProjectRuns = async (projId: string) => {
    setLoading(true);
    try {
      const runs = await api.getTestRuns(projId);
      setTestRuns(runs);
      if (runs.length >= 2) {
        // Default baseline to older run, comparison to newest run
        setBaselineRunId(runs[runs.length - 1].id);
        setComparisonRunId(runs[0].id);
      } else if (runs.length === 1) {
        setBaselineRunId(runs[0].id);
        setComparisonRunId(runs[0].id);
      }
      const history = await api.getComparisons(projId);
      setHistoricalComparisons(history);
      if (history.length > 0 && !comparisonResult) {
        setComparisonResult(normalizeComparison(history[0]));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const normalizeComparison = (record: any) => {
    if (!record) return null;
    let newlyFailing: any[] = [];
    let newlyPassing: any[] = [];
    let commonFailures: any[] = [];

    if (record.newly_failing_json) {
      try { newlyFailing = JSON.parse(record.newly_failing_json); } catch {}
    } else if (record.regressions_json) {
      try { newlyFailing = JSON.parse(record.regressions_json); } catch {}
    } else if (Array.isArray(record.regressions)) {
      newlyFailing = record.regressions;
    }

    if (record.newly_passing_json) {
      try { newlyPassing = JSON.parse(record.newly_passing_json); } catch {}
    } else if (record.fixes_json) {
      try { newlyPassing = JSON.parse(record.fixes_json); } catch {}
    } else if (Array.isArray(record.fixes)) {
      newlyPassing = record.fixes;
    }

    if (record.common_failures_json) {
      try { commonFailures = JSON.parse(record.common_failures_json); } catch {}
    } else if (Array.isArray(record.still_failing)) {
      commonFailures = record.still_failing;
    }

    return {
      baseline_run_id: record.baseline_run_id,
      comparison_run_id: record.comparison_run_id,
      regressions_count: record.regressions_count ?? newlyFailing.length,
      fixes_count: record.fixes_count ?? newlyPassing.length,
      regressions: newlyFailing.map((r: any) =>
        typeof r === "string" ? { test_name: r, error_message: "Newly failing in candidate run" } : r
      ),
      fixes: newlyPassing.map((f: any) =>
        typeof f === "string" ? { test_name: f } : f
      ),
      still_failing: commonFailures.map((c: any) =>
        typeof c === "string" ? { test_name: c } : c
      ),
      still_passing: Array.isArray(record.still_passing) ? record.still_passing : [],
      summary: record.summary || record.summary_text,
      duration_delta_ms: record.duration_delta_ms ?? 0.0,
    };
  };

  const handleRunComparison = async () => {
    if (!baselineRunId || !comparisonRunId) return;
    setComparing(true);
    setError(null);
    try {
      const res = await api.compareRuns(baselineRunId, comparisonRunId);
      setComparisonResult(normalizeComparison(res));
      // Refresh history
      const history = await api.getComparisons(selectedProjectId);
      setHistoricalComparisons(history);
    } catch (err: any) {
      setError(err.message || "Failed to compare test runs.");
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <GitCompare className="h-6 w-6 text-brand-primary" />
            Run Comparison & Regression Differential
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Diff any two execution runs side-by-side to detect newly introduced regressions, verify bug fixes, and track execution duration deltas.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="px-3.5 py-1.5 rounded-lg bg-surface border border-border text-sm text-foreground focus:outline-none focus:border-brand-primary"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Run Selector Bar */}
      <div className="p-5 rounded-2xl bg-surface border border-border">
        <div className="grid grid-cols-1 md:grid-cols-7 gap-4 items-center">
          <div className="md:col-span-3 space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              1. Baseline Run (Older / Control)
            </label>
            <select
              value={baselineRunId}
              onChange={(e) => setBaselineRunId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-surface-elevated border border-border text-sm font-mono text-foreground focus:outline-none focus:border-brand-primary"
            >
              {testRuns.map((r) => (
                <option key={r.id} value={r.id}>
                  Run #{r.id.slice(0, 8)} — {r.passed_count} Pass / {r.failed_count} Fail (
                  {new Date(r.created_at).toLocaleTimeString()})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex items-center justify-center pt-5">
            <div className="h-8 w-8 rounded-full bg-surface-elevated border border-border flex items-center justify-center text-muted-foreground">
              <ArrowRight className="h-4 w-4" />
            </div>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              2. Comparison Run (Newer / PR Candidate)
            </label>
            <select
              value={comparisonRunId}
              onChange={(e) => setComparisonRunId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-surface-elevated border border-border text-sm font-mono text-foreground focus:outline-none focus:border-brand-primary"
            >
              {testRuns.map((r) => (
                <option key={r.id} value={r.id}>
                  Run #{r.id.slice(0, 8)} — {r.passed_count} Pass / {r.failed_count} Fail (
                  {new Date(r.created_at).toLocaleTimeString()})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-border/50 flex justify-end">
          <button
            onClick={handleRunComparison}
            disabled={comparing || !baselineRunId || !comparisonRunId}
            className="px-5 py-2 rounded-xl bg-brand-primary text-white text-sm font-medium hover:bg-brand-primary/90 transition-all flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            <GitCompare className={`h-4 w-4 ${comparing ? "animate-spin" : ""}`} />
            {comparing ? "Analyzing Run Differential..." : "Compute Differential"}
          </button>
        </div>
      </div>

      {/* Comparison Analysis Output */}
      {comparisonResult ? (
        <div className="space-y-6">
          {/* Summary Stat Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-surface border border-border">
              <span className="text-xs font-medium text-muted-foreground block">Net Regressions</span>
              <div className="mt-2 flex items-baseline gap-2">
                <span
                  className={`text-2xl font-bold font-mono ${
                    comparisonResult.regressions_count > 0 ? "text-red-400" : "text-emerald-400"
                  }`}
                >
                  {comparisonResult.regressions_count}
                </span>
                <span className="text-xs text-muted-foreground">passed → failed</span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-surface border border-border">
              <span className="text-xs font-medium text-muted-foreground block">Verified Fixes</span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-emerald-400">
                  {comparisonResult.fixes_count}
                </span>
                <span className="text-xs text-muted-foreground">failed → passed</span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-surface border border-border">
              <span className="text-xs font-medium text-muted-foreground block">Still Failing</span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-amber-400">
                  {comparisonResult.still_failing?.length ?? 0}
                </span>
                <span className="text-xs text-muted-foreground">unresolved</span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-surface border border-border">
              <span className="text-xs font-medium text-muted-foreground block">Still Passing</span>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-foreground">
                  {comparisonResult.still_passing?.length ?? 0}
                </span>
                <span className="text-xs text-muted-foreground">stable</span>
              </div>
            </div>
          </div>

          {/* Summary Banner */}
          {comparisonResult.summary && (
            <div className="p-4 rounded-2xl bg-surface border border-border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-foreground">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">Differential Summary:</span>
                <span className="text-muted-foreground">{comparisonResult.summary}</span>
              </div>
              {comparisonResult.duration_delta_ms !== undefined && (
                <span className="text-xs font-mono text-muted-foreground shrink-0">
                  Duration Δ: {comparisonResult.duration_delta_ms > 0 ? `+${comparisonResult.duration_delta_ms}` : comparisonResult.duration_delta_ms}ms
                </span>
              )}
            </div>
          )}

          {/* Differential Details Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Regressions Card */}
            <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <TrendingDown className="h-5 w-5 text-red-400" />
                  Newly Introduced Regressions ({comparisonResult.regressions_count})
                </h3>
              </div>
              {comparisonResult.regressions?.length > 0 ? (
                <div className="space-y-3">
                  {comparisonResult.regressions.map((reg: any, i: number) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-sm space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-red-300">{reg.test_name}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-red-500/20 text-red-300 font-semibold">
                          REGRESSION
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground font-mono">{reg.error_message || "Assertion failed"}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-muted-foreground bg-surface-elevated/40 rounded-xl">
                  No regressions detected between these two test executions.
                </div>
              )}
            </div>

            {/* Verified Fixes Card */}
            <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-emerald-400" />
                  Recovered / Verified Fixes ({comparisonResult.fixes_count})
                </h3>
              </div>
              {comparisonResult.fixes?.length > 0 ? (
                <div className="space-y-3">
                  {comparisonResult.fixes.map((fix: any, i: number) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-emerald-300">{fix.test_name}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                          FIXED
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">Previously failed, now passing in sandbox run.</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-muted-foreground bg-surface-elevated/40 rounded-xl">
                  No failing tests recovered to passing in this comparison run.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-12 text-center text-sm text-muted-foreground bg-surface/50 rounded-2xl border border-dashed border-border">
          Select a baseline and comparison run above and click &quot;Compute Differential&quot; to inspect regression evidence.
        </div>
      )}

      {/* Historical Comparison Audits */}
      {historicalComparisons.length > 0 && (
        <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <History className="h-5 w-5 text-brand-primary" />
            Historical Comparison Runs
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border/60 text-xs text-muted-foreground uppercase">
                  <th className="py-2.5">Date</th>
                  <th className="py-2.5">Baseline Run</th>
                  <th className="py-2.5">Comparison Run</th>
                  <th className="py-2.5">Regressions</th>
                  <th className="py-2.5">Fixes</th>
                  <th className="py-2.5 text-right">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 font-mono text-xs">
                {historicalComparisons.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-elevated/40">
                    <td className="py-3 text-muted-foreground font-sans">
                      {new Date(c.created_at).toLocaleString()}
                    </td>
                    <td className="py-3 text-brand-primary">#{c.baseline_run_id?.slice(0, 8)}</td>
                    <td className="py-3 text-brand-primary">#{c.comparison_run_id?.slice(0, 8)}</td>
                    <td className="py-3 text-red-400 font-bold">{c.regressions_count}</td>
                    <td className="py-3 text-emerald-400 font-bold">{c.fixes_count}</td>
                    <td className="py-3 text-right font-sans">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          c.regressions_count === 0
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            : "bg-red-500/10 text-red-400 border border-red-500/20"
                        }`}
                      >
                        {c.regressions_count === 0 ? "STABLE" : "REGRESSION"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

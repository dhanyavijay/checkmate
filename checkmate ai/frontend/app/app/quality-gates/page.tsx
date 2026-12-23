"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Play,
  Save,
  RotateCcw,
  Sparkles,
  ArrowRight,
  Sliders,
  FileCheck2,
} from "lucide-react";

export default function QualityGatesPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [gate, setGate] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [message, setMessage] = useState<string | null>(null);

  // Editable thresholds
  const [minPassRate, setMinPassRate] = useState<number>(100);
  const [minCoverage, setMinCoverage] = useState<number>(80);
  const [minMutationScore, setMinMutationScore] = useState<number>(70);
  const [maxCritical, setMaxCritical] = useState<number>(0);
  const [maxHigh, setMaxHigh] = useState<number>(0);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadGate(selectedProjectId);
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

  const loadGate = async (projId: string) => {
    setLoading(true);
    try {
      const data = await api.getQualityGate(projId);
      setGate(data);
      setMinPassRate(data.min_pass_rate ?? 100);
      setMinCoverage(data.min_coverage ?? 80);
      setMinMutationScore(data.min_mutation_score ?? 70);
      setMaxCritical(data.max_critical_findings ?? 0);
      setMaxHigh(data.max_high_findings ?? 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveThresholds = async () => {
    if (!gate) return;
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateQualityGate(gate.id, {
        min_pass_rate: minPassRate,
        min_coverage: minCoverage,
        min_mutation_score: minMutationScore,
        max_critical_findings: maxCritical,
        max_high_findings: maxHigh,
      });
      setGate(updated);
      setMessage("Quality gate thresholds saved successfully.");
      setTimeout(() => setMessage(null), 4000);
    } catch (err: any) {
      setMessage(`Save failed: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleEvaluateGate = async () => {
    if (!gate) return;
    setEvaluating(true);
    setMessage(null);
    try {
      const res = await api.evaluateQualityGate(gate.id);
      const statusText = (res.status || res.evaluation?.status || "evaluated").toUpperCase();
      setMessage(`Evaluation complete: Status is ${statusText}`);
      await loadGate(selectedProjectId);
    } catch (err: any) {
      setMessage(`Evaluation failed: ${err.message}`);
    } finally {
      setEvaluating(false);
    }
  };

  const parsedRules: any[] = (() => {
    if (gate?.rules_breakdown_json) {
      try {
        const r = JSON.parse(gate.rules_breakdown_json);
        return Array.isArray(r) ? r : r.rules || [];
      } catch {
        return [];
      }
    }
    if (gate?.evaluation_result_json) {
      try {
        const parsed = JSON.parse(gate.evaluation_result_json);
        return Array.isArray(parsed) ? parsed : parsed.rules || [];
      } catch {
        return [];
      }
    }
    return [];
  })();

  const gateStatus = gate?.last_evaluation_status || gate?.status || "not_evaluated";
  const gateSummary =
    gate?.last_evaluation_summary ||
    gate?.summary ||
    "This release gate has not been evaluated against the latest test execution and security analysis runs.";

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-brand-primary" />
            Quality Gates & Release Readiness
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Automated production release verification gates enforcing deterministic thresholds on test pass rates, code coverage, mutation scores, and AST security defects.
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

          <button
            onClick={handleEvaluateGate}
            disabled={evaluating || !gate}
            className="px-4 py-1.5 rounded-lg bg-brand-primary text-white text-sm font-medium hover:bg-brand-primary/90 transition-all flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            <Play className={`h-4 w-4 ${evaluating ? "animate-spin" : ""}`} />
            {evaluating ? "Evaluating Gate..." : "Evaluate Gate Now"}
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-surface-elevated border border-brand-primary/30 text-sm text-foreground flex items-center justify-between">
          <span>{message}</span>
          <button onClick={() => setMessage(null)} className="text-xs text-muted-foreground hover:text-foreground">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-sm text-muted-foreground">Loading quality gate status...</div>
      ) : !gate ? (
        <div className="p-12 text-center text-sm text-muted-foreground">No quality gate configured for this project.</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Overall Status Card & Evaluation Breakdown */}
          <div className="lg:col-span-2 space-y-6">
            {/* Gate Status Banner */}
            <div
              className={`p-6 rounded-2xl border transition-all ${
                gateStatus === "passed"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : gateStatus === "failed"
                  ? "bg-red-500/10 border-red-500/30 text-red-300"
                  : "bg-surface-elevated border-border text-muted-foreground"
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2.5">
                    {gateStatus === "passed" ? (
                      <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                    ) : gateStatus === "failed" ? (
                      <XCircle className="h-6 w-6 text-red-400" />
                    ) : (
                      <AlertTriangle className="h-6 w-6 text-amber-400" />
                    )}
                    <span className="text-xl font-bold uppercase tracking-wider text-foreground">
                      Status: {gateStatus}
                    </span>
                  </div>
                  <p className="text-sm mt-2 text-foreground/80 max-w-xl">
                    {gateSummary}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-muted-foreground block">Last Evaluated</span>
                  <span className="text-xs font-mono text-foreground">
                    {gate.last_evaluated_at
                      ? new Date(gate.last_evaluated_at).toLocaleString()
                      : "Never"}
                  </span>
                </div>
              </div>
            </div>

            {/* Rule Verification Table */}
            <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <FileCheck2 className="h-5 w-5 text-brand-primary" />
                  Deterministic Rule Evaluations
                </h3>
                <span className="text-xs text-muted-foreground">Derived from stored test & AST evidence</span>
              </div>

              {parsedRules.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border/60 text-xs text-muted-foreground uppercase">
                        <th className="py-2.5">Rule / Policy</th>
                        <th className="py-2.5">Threshold Target</th>
                        <th className="py-2.5">Actual Evidence</th>
                        <th className="py-2.5 text-right">Verdict</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {parsedRules.map((rule: any, i: number) => {
                        const rulePassed = rule.status === "passed" || rule.passed === true;
                        const ruleName = rule.rule || rule.name;
                        const ruleTarget = rule.threshold || rule.target;
                        const ruleActual = rule.measured !== null && rule.measured !== undefined ? String(rule.measured) : (rule.actual !== null && rule.actual !== undefined ? String(rule.actual) : "Not Measured");
                        return (
                          <tr key={i} className="hover:bg-surface-elevated/40">
                            <td className="py-3">
                              <span className="font-medium text-foreground block">{ruleName}</span>
                              {rule.evidence && (
                                <span className="text-xs text-muted-foreground block font-mono mt-0.5">{rule.evidence}</span>
                              )}
                            </td>
                            <td className="py-3 font-mono text-xs text-muted-foreground">{ruleTarget}</td>
                            <td className="py-3 font-mono text-xs text-foreground font-semibold">
                              {ruleActual}
                            </td>
                            <td className="py-3 text-right">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  rulePassed
                                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                    : "bg-red-500/10 text-red-400 border border-red-500/20"
                                }`}
                              >
                                {rulePassed ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" /> PASS
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="h-3 w-3" /> FAIL
                                  </>
                                )}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-sm text-muted-foreground bg-surface-elevated/30 rounded-xl border border-dashed border-border">
                  Click <strong>&quot;Evaluate Gate Now&quot;</strong> above to execute verification against current test runs, code coverage metrics, and AST analysis findings.
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Threshold Configuration Form */}
          <div className="space-y-6">
            <div className="p-6 rounded-2xl bg-surface border border-border space-y-5">
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-brand-primary" />
                  Policy Thresholds
                </h3>
                <span className="text-xs text-muted-foreground">Adjust limits</span>
              </div>

              <div className="space-y-4 text-sm">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Minimum Test Pass Rate (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={minPassRate}
                    onChange={(e) => setMinPassRate(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg bg-surface-elevated border border-border text-foreground font-mono focus:border-brand-primary focus:outline-none"
                  />
                  <span className="text-[11px] text-muted-foreground">Strict 100% required for zero regressions.</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Minimum Statement Coverage (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={minCoverage}
                    onChange={(e) => setMinCoverage(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg bg-surface-elevated border border-border text-foreground font-mono focus:border-brand-primary focus:outline-none"
                  />
                  <span className="text-[11px] text-muted-foreground">Measured via pytest-cov coverage engine.</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Minimum Mutation Score (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={minMutationScore}
                    onChange={(e) => setMinMutationScore(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg bg-surface-elevated border border-border text-foreground font-mono focus:border-brand-primary focus:outline-none"
                  />
                  <span className="text-[11px] text-muted-foreground">Evaluates test suite fault-detection depth.</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Maximum Critical AST Findings
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={maxCritical}
                    onChange={(e) => setMaxCritical(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg bg-surface-elevated border border-border text-foreground font-mono focus:border-brand-primary focus:outline-none"
                  />
                  <span className="text-[11px] text-muted-foreground">Blocks release if ZeroDivision or SQL injection found.</span>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Maximum High-Severity Findings
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={maxHigh}
                    onChange={(e) => setMaxHigh(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg bg-surface-elevated border border-border text-foreground font-mono focus:border-brand-primary focus:outline-none"
                  />
                  <span className="text-[11px] text-muted-foreground">Blocks release on dangerous shell=True or missing keys.</span>
                </div>

                <button
                  onClick={handleSaveThresholds}
                  disabled={saving}
                  className="w-full py-2 px-4 rounded-xl bg-surface-elevated hover:bg-brand-primary text-foreground hover:text-white border border-border text-sm font-medium transition-all flex items-center justify-center gap-2"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving Policy..." : "Update Gate Policies"}
                </button>
              </div>
            </div>

            {/* Release Sign-off Note */}
            <div className="p-5 rounded-2xl bg-surface-elevated/40 border border-border/80 text-xs text-muted-foreground space-y-2">
              <span className="font-semibold text-foreground block">Engineering Rigor Principle</span>
              <p>
                Checkmate AI release gates never manufacture synthetic pass results. If coverage has not been measured or tests have not run, the gate defaults to <strong>FAIL / INCOMPLETE</strong>.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

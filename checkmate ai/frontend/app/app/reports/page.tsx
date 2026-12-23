"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  FileText,
  Download,
  Printer,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Code,
  Activity,
  Layers,
  Calendar,
  ExternalLink,
} from "lucide-react";

export default function ReportsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadReport(selectedProjectId);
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

  const loadReport = async (projId: string) => {
    setLoading(true);
    try {
      const data = await api.getReportSummary(projId);
      setReport(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!selectedProjectId) return;
    window.open(api.getExportCsvUrl(selectedProjectId), "_blank");
  };

  const handleOpenHtmlReport = () => {
    if (!selectedProjectId) return;
    window.open(api.getExportHtmlUrl(selectedProjectId), "_blank");
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <FileText className="h-6 w-6 text-brand-primary" />
            Executive Quality Reports & Export
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Generate and export comprehensive audit reports with verified execution metrics, AST vulnerability counts, and release gate attestations.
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
            onClick={handleDownloadCsv}
            disabled={!selectedProjectId}
            className="px-3.5 py-1.5 rounded-lg bg-surface border border-border text-sm font-medium text-foreground hover:bg-surface-elevated transition-all flex items-center gap-2"
          >
            <Download className="h-4 w-4 text-muted-foreground" />
            Export CSV
          </button>

          <button
            onClick={handleOpenHtmlReport}
            disabled={!selectedProjectId}
            className="px-4 py-1.5 rounded-lg bg-brand-primary text-white text-sm font-medium hover:bg-brand-primary/90 transition-all flex items-center gap-2 shadow-sm"
          >
            <Printer className="h-4 w-4" />
            Print / HTML Report
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-sm text-muted-foreground">Loading executive report...</div>
      ) : !report ? (
        <div className="p-12 text-center text-sm text-muted-foreground">No audit data available for this project.</div>
      ) : (
        <div className="space-y-6">
          {/* Executive Header Banner */}
          <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/50 pb-4">
              <div>
                <span className="text-xs uppercase tracking-wider text-brand-primary font-bold">
                  Checkmate AI Audit Attestation
                </span>
                <h2 className="text-xl font-bold text-foreground mt-0.5">{report.project_name}</h2>
                <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                  <span>Language: {report.language}</span>
                  <span>•</span>
                  <span>Source Files: {report.source_files_count}</span>
                  <span>•</span>
                  <span>Generated: {new Date(report.generated_at).toLocaleString()}</span>
                </div>
              </div>

              <div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                    report.gate_verdict === "passed"
                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                      : "bg-red-500/10 text-red-400 border border-red-500/20"
                  }`}
                >
                  {report.gate_verdict === "passed" ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" /> GATE PASSED
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4" /> GATE FAILED
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* High-Level KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-border/50">
                <span className="text-xs text-muted-foreground block">Pass Rate</span>
                <span className="text-2xl font-bold font-mono text-foreground mt-1 block">
                  {report.pass_rate !== null ? `${report.pass_rate}%` : "N/A"}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {report.passed_tests} pass / {report.failed_tests} fail
                </span>
              </div>

              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-border/50">
                <span className="text-xs text-muted-foreground block">Statement Coverage</span>
                <span className="text-2xl font-bold font-mono text-emerald-400 mt-1 block">
                  {report.coverage_percentage !== null ? `${report.coverage_percentage}%` : "Not measured"}
                </span>
                <span className="text-[11px] text-muted-foreground">pytest-cov isolated instrumentation</span>
              </div>

              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-border/50">
                <span className="text-xs text-muted-foreground block">Mutation Fault Score</span>
                <span className="text-2xl font-bold font-mono text-brand-primary mt-1 block">
                  {report.mutation_score !== null ? `${report.mutation_score}%` : "Not evaluated"}
                </span>
                <span className="text-[11px] text-muted-foreground">AST mutator resilience score</span>
              </div>

              <div className="p-4 rounded-xl bg-surface-elevated/40 border border-border/50">
                <span className="text-xs text-muted-foreground block">Critical AST Findings</span>
                <span
                  className={`text-2xl font-bold font-mono mt-1 block ${
                    report.findings_summary?.critical > 0 ? "text-red-400" : "text-foreground"
                  }`}
                >
                  {report.findings_summary?.critical ?? 0}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {report.findings_summary?.high ?? 0} high / {report.findings_summary?.medium ?? 0} med
                </span>
              </div>
            </div>
          </div>

          {/* Test Execution Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
              <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                <Activity className="h-5 w-5 text-brand-primary" />
                Latest Test Execution Audit
              </h3>
              {report.latest_run ? (
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between py-2 border-b border-border/40">
                    <span className="text-muted-foreground">Run ID</span>
                    <span className="font-mono text-xs text-foreground">#{report.latest_run.id?.slice(0, 8)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border/40">
                    <span className="text-muted-foreground">Environment</span>
                    <span className="text-foreground">{report.latest_run.environment || "Isolated Subprocess"}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border/40">
                    <span className="text-muted-foreground">Execution Duration</span>
                    <span className="font-mono text-foreground">{report.latest_run.duration_ms} ms</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border/40">
                    <span className="text-muted-foreground">Completed At</span>
                    <span className="text-foreground">
                      {report.latest_run.completed_at
                        ? new Date(report.latest_run.completed_at).toLocaleString()
                        : "N/A"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-muted-foreground">No test run recorded yet.</div>
              )}
            </div>

            <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
              <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand-primary" />
                AST Static Security & Correctness Audit
              </h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-border/40">
                  <span className="text-muted-foreground">Total AST Findings</span>
                  <span className="font-mono text-foreground">{report.total_findings}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border/40">
                  <span className="text-muted-foreground">Critical Vulnerabilities</span>
                  <span className="font-mono text-red-400 font-bold">{report.findings_summary?.critical ?? 0}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border/40">
                  <span className="text-muted-foreground">High Risk Patterns</span>
                  <span className="font-mono text-amber-400 font-semibold">{report.findings_summary?.high ?? 0}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border/40">
                  <span className="text-muted-foreground">Analysis Verification Mode</span>
                  <span className="text-emerald-400 text-xs font-semibold">Deterministic Python AST Inspection</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

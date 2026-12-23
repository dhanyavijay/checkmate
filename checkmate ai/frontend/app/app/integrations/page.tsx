"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  Boxes,
  Cpu,
  Shield,
  Container,
  GitBranch,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ExternalLink,
  Terminal,
  HelpCircle,
} from "lucide-react";

export default function IntegrationsPage() {
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    loadIntegrations();
  }, []);

  const loadIntegrations = async () => {
    setLoading(true);
    try {
      const data = await api.getIntegrations();
      setIntegrations(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getIntegrationIcon = (id: string) => {
    switch (id) {
      case "ollama":
        return <Cpu className="h-6 w-6 text-brand-primary" />;
      case "isolated_sandbox":
        return <Shield className="h-6 w-6 text-emerald-400" />;
      case "docker_sandbox":
        return <Container className="h-6 w-6 text-sky-400" />;
      case "git_vcs":
        return <GitBranch className="h-6 w-6 text-amber-400" />;
      default:
        return <Boxes className="h-6 w-6 text-brand-primary" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Boxes className="h-6 w-6 text-brand-primary" />
            Ecosystem Integrations & Runners
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time health status of connected AI providers, container engines, isolated execution sandboxes, and version control systems.
          </p>
        </div>

        <button
          onClick={loadIntegrations}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-surface border border-border text-sm font-medium text-foreground hover:bg-surface-elevated transition-all flex items-center gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Re-check Services
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-sm text-muted-foreground">Probing infrastructure services...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {integrations.map((item) => (
            <div
              key={item.id}
              className="p-6 rounded-2xl bg-surface border border-border hover:border-border/80 transition-all flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="p-3 rounded-xl bg-surface-elevated border border-border">
                    {getIntegrationIcon(item.id)}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
                      item.status === "connected"
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        : "bg-surface-elevated text-muted-foreground border border-border"
                    }`}
                  >
                    {item.status === "connected" ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> CONNECTED
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" /> DISCONNECTED
                      </>
                    )}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-foreground">{item.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{item.description}</p>
                </div>
              </div>

              {/* Status Note & Diagnostics */}
              <div className="pt-3 border-t border-border/50 text-xs space-y-2">
                <div className="flex items-start gap-2 text-foreground/80 font-mono text-[11px] bg-surface-elevated/40 p-2.5 rounded-lg border border-border/50">
                  <Terminal className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                  <span>{item.status_message}</span>
                </div>

                {item.id === "ollama" && (
                  <div className="space-y-2 pt-1 text-[11px] text-muted-foreground">
                    {item.models_available?.length > 0 ? (
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">Available Models:</span>
                        <div className="flex flex-wrap gap-1">
                          {item.models_available.map((m: string) => (
                            <span key={m} className="px-1.5 py-0.5 rounded bg-surface-elevated text-foreground font-mono">
                              {m}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-300">
                        <strong>Zero-cost AI setup:</strong> Run <code>ollama run llama3:8b</code> on host machine to activate offline AI generation. If offline, Checkmate uses its built-in deterministic heuristic rule engine automatically.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Security Architecture Reference Callout */}
      <div className="p-6 rounded-2xl bg-surface-elevated/30 border border-border space-y-3">
        <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-brand-primary" />
          Air-Gapped & Offline Verification Philosophy
        </h4>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Checkmate AI was designed with a strict zero-paid-API mandate. All test execution occurs inside isolated ephemeral environments with process timeouts, path traversal guards, and SSRF destination blocking. No proprietary source code is ever transmitted to cloud LLMs without explicit authorization.
        </p>
      </div>
    </div>
  );
}

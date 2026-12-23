"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  Settings,
  Save,
  Cpu,
  Clock,
  Shield,
  Palette,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from "lucide-react";

export default function SettingsPage() {
  const [ollamaUrl, setOllamaUrl] = useState<string>("http://localhost:11434");
  const [ollamaModel, setOllamaModel] = useState<string>("llama3:8b");
  const [timeoutSeconds, setTimeoutSeconds] = useState<number>(30);
  const [sandboxMode, setSandboxMode] = useState<string>("subprocess_isolated");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await api.getSettings();
      if (data.ollama_url) setOllamaUrl(data.ollama_url);
      if (data.ollama_model) setOllamaModel(data.ollama_model);
      if (data.execution_timeout_seconds) setTimeoutSeconds(Number(data.execution_timeout_seconds));
      if (data.sandbox_mode) setSandboxMode(data.sandbox_mode);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await api.updateSettings({
        ollama_url: ollamaUrl,
        ollama_model: ollamaModel,
        execution_timeout_seconds: timeoutSeconds,
        sandbox_mode: sandboxMode,
      });
      setMessage({ text: "System preferences saved successfully.", type: "success" });
      setTimeout(() => setMessage(null), 4000);
    } catch (err: any) {
      setMessage({ text: err.message || "Failed to update settings.", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Page Header */}
      <div className="border-b border-border/40 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
          <Settings className="h-6 w-6 text-brand-primary" />
          Workspace Configuration & Engine Settings
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure local AI inference providers, test execution timeouts, sandbox isolation boundaries, and default policies.
        </p>
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl text-sm flex items-center gap-2 ${
            message.type === "success"
              ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
              : "bg-red-500/10 border border-red-500/20 text-red-400"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertCircle className="h-4 w-4" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-sm text-muted-foreground">Loading settings...</div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* AI Provider Section */}
          <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Cpu className="h-5 w-5 text-brand-primary" />
              Local AI Engine (Zero-Cost Inference)
            </h3>
            <p className="text-xs text-muted-foreground">
              Checkmate AI natively connects to your host Ollama instance for local model execution without cloud API subscriptions.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Ollama Base Endpoint URL
                </label>
                <input
                  type="text"
                  value={ollamaUrl}
                  onChange={(e) => setOllamaUrl(e.target.value)}
                  placeholder="http://localhost:11434"
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-elevated border border-border text-foreground font-mono text-sm focus:outline-none focus:border-brand-primary"
                />
                <span className="text-[11px] text-muted-foreground block mt-1">
                  Default: http://localhost:11434 (Standard Ollama daemon port)
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Designated LLM Model
                </label>
                <input
                  type="text"
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  placeholder="llama3:8b"
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-elevated border border-border text-foreground font-mono text-sm focus:outline-none focus:border-brand-primary"
                />
                <span className="text-[11px] text-muted-foreground block mt-1">
                  e.g., llama3:8b, mistral, codellama, deepseek-coder
                </span>
              </div>
            </div>
          </div>

          {/* Test Execution & Sandbox Policy */}
          <div className="p-6 rounded-2xl bg-surface border border-border space-y-4">
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Shield className="h-5 w-5 text-emerald-400" />
              Secure Execution & Sandbox Boundaries
            </h3>
            <p className="text-xs text-muted-foreground">
              Controls execution isolation limits to prevent infinite loops, resource starvation, or accidental disk overwrites.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Max Execution Timeout (Seconds)
                </label>
                <input
                  type="number"
                  min="5"
                  max="300"
                  value={timeoutSeconds}
                  onChange={(e) => setTimeoutSeconds(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-elevated border border-border text-foreground font-mono text-sm focus:outline-none focus:border-brand-primary"
                />
                <span className="text-[11px] text-muted-foreground block mt-1">
                  Jobs exceeding this limit are terminated with an ExecutionTimeout error.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Isolation Architecture Mode
                </label>
                <select
                  value={sandboxMode}
                  onChange={(e) => setSandboxMode(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-elevated border border-border text-foreground text-sm focus:outline-none focus:border-brand-primary"
                >
                  <option value="subprocess_isolated">
                    Isolated Ephemeral Subprocess (Air-Gapped Temp Directory)
                  </option>
                  <option value="docker_container">
                    Ephemeral Docker Container (Requires Host Docker Daemon)
                  </option>
                </select>
                <span className="text-[11px] text-muted-foreground block mt-1">
                  Both modes isolate generated code from the backend server process.
                </span>
              </div>
            </div>
          </div>

          {/* Save Button */}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-brand-primary text-white text-sm font-medium hover:bg-brand-primary/90 transition-all flex items-center gap-2 shadow-sm disabled:opacity-50"
            >
              <Save className={`h-4 w-4 ${saving ? "animate-spin" : ""}`} />
              {saving ? "Saving Settings..." : "Save Preferences"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

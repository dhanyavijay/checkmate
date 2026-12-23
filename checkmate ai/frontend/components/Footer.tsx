import React from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Shield, Cpu, Terminal, CheckCircle2 } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-slate-800/80 bg-[#060910] text-slate-400 py-16 px-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-5 gap-10">
        {/* Brand Col */}
        <div className="md:col-span-2 space-y-4">
          <Logo size="md" />
          <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
            Checkmate AI is an autonomous quality engineering agent built for modern engineering teams. Turn code and specifications into verified tests, execute in isolated sandboxes, and prove release readiness before deployment.
          </p>
          <div className="flex items-center gap-2 text-[11px] font-mono text-emerald-400">
            <CheckCircle2 size={13} />
            <span>Generative Intent, Deterministic Core</span>
          </div>
        </div>

        {/* Links Col 1: Platform */}
        <div className="space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-white font-bold">
            Platform
          </div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/app/analysis" className="hover:text-emerald-400 transition">Static AST Analysis</Link></li>
            <li><Link href="/app/test-generation" className="hover:text-emerald-400 transition">Test Generation Studio</Link></li>
            <li><Link href="/app/execution" className="hover:text-emerald-400 transition">Isolated Execution Center</Link></li>
            <li><Link href="/app/investigation" className="hover:text-emerald-400 transition">Failure Investigation</Link></li>
            <li><Link href="/app/fixes" className="hover:text-emerald-400 transition">Fix Review & Diff</Link></li>
          </ul>
        </div>

        {/* Links Col 2: Testing */}
        <div className="space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-white font-bold">
            Testing Suites
          </div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/app/api-testing" className="hover:text-emerald-400 transition">API Testing (OpenAPI)</Link></li>
            <li><Link href="/app/browser-testing" className="hover:text-emerald-400 transition">Playwright Web Testing</Link></li>
            <li><Link href="/app/coverage" className="hover:text-emerald-400 transition">Coverage Instrumentation</Link></li>
            <li><Link href="/app/mutation" className="hover:text-emerald-400 transition">AST Mutation Testing</Link></li>
            <li><Link href="/app/quality-gates" className="hover:text-emerald-400 transition">Quality Gates Audit</Link></li>
          </ul>
        </div>

        {/* Links Col 3: Architecture & Project */}
        <div className="space-y-3">
          <div className="text-xs font-mono uppercase tracking-wider text-white font-bold">
            Project Info
          </div>
          <ul className="space-y-2 text-xs">
            <li className="text-slate-400">Final Year B.Tech Project</li>
            <li className="text-slate-400">AI & Data Science (Team of 3)</li>
            <li><Link href="/app/integrations" className="hover:text-emerald-400 transition">Local Ollama Setup</Link></li>
            <li><Link href="/app/reports" className="hover:text-emerald-400 transition">Executive Reports</Link></li>
            <li><a href="http://127.0.0.1:8000/docs" target="_blank" rel="noreferrer" className="hover:text-emerald-400 transition">FastAPI Swagger Docs</a></li>
          </ul>
        </div>
      </div>

      <div className="max-w-7xl mx-auto pt-10 mt-10 border-t border-slate-800/60 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 font-mono">
        <div>
          © 2026 Checkmate AI. Every change deserves proof.
        </div>
        <div className="flex items-center gap-6 mt-4 sm:mt-0">
          <span>Enterprise Grade</span>
          <span>Zero Paid API Requirement</span>
          <span>Isolated Subprocess Sandbox</span>
        </div>
      </div>
    </footer>
  );
}

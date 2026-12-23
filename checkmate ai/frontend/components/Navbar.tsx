"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Sparkles, Terminal, Globe2, ShieldCheck, Cpu } from "lucide-react";
import { Logo } from "@/components/Logo";

export function Navbar() {
  const [solutionsOpen, setSolutionsOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-800/80 bg-[#080C14]/90 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto flex h-18 items-center justify-between px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-3">
          <Logo size="md" />
        </Link>

        {/* Links */}
        <nav className="hidden md:flex items-center gap-8 text-xs font-mono uppercase tracking-wider text-slate-300">
          <div className="relative group">
            <button
              onClick={() => setSolutionsOpen(!solutionsOpen)}
              className="flex items-center gap-1.5 hover:text-emerald-400 transition py-2"
            >
              Capabilities <ChevronDown size={14} className="group-hover:rotate-180 transition-transform duration-200" />
            </button>
            <div className="absolute top-full left-0 w-72 p-3 bg-slate-900/95 border border-slate-800 rounded-xl shadow-2xl backdrop-blur-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
              <Link href="/app/analysis" className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-800/70 transition">
                <Sparkles size={16} className="text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white lowercase first-letter:uppercase">Code Analysis & Risk</div>
                  <div className="text-[11px] text-slate-400 lowercase first-letter:uppercase mt-0.5">AST static inspection & vulnerabilities</div>
                </div>
              </Link>
              <Link href="/app/api-testing" className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-800/70 transition">
                <Terminal size={16} className="text-cyan-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white lowercase first-letter:uppercase">API Testing Studio</div>
                  <div className="text-[11px] text-slate-400 lowercase first-letter:uppercase mt-0.5">OpenAPI parsing & SSRF-safe suites</div>
                </div>
              </Link>
              <Link href="/app/browser-testing" className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-800/70 transition">
                <Globe2 size={16} className="text-indigo-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white lowercase first-letter:uppercase">Browser Testing</div>
                  <div className="text-[11px] text-slate-400 lowercase first-letter:uppercase mt-0.5">Playwright UI workflow automation</div>
                </div>
              </Link>
              <Link href="/app/quality-gates" className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-800/70 transition">
                <ShieldCheck size={16} className="text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white lowercase first-letter:uppercase">Quality Gates</div>
                  <div className="text-[11px] text-slate-400 lowercase first-letter:uppercase mt-0.5">Automated release readiness audit</div>
                </div>
              </Link>
            </div>
          </div>

          <Link href="#workflow" className="hover:text-emerald-400 transition">
            Workflow
          </Link>
          <Link href="#architecture" className="hover:text-emerald-400 transition">
            Architecture
          </Link>
          <Link href="#demo" className="hover:text-emerald-400 transition">
            Interactive Demo
          </Link>
          <Link href="/app/overview" className="hover:text-emerald-400 transition">
            Workspace
          </Link>
        </nav>

        {/* CTA Actions */}
        <div className="flex items-center gap-4">
          <Link
            href="/app/overview"
            className="text-xs font-mono font-medium text-slate-300 hover:text-white transition px-3 py-2"
          >
            Sign In
          </Link>
          <Link
            href="/app/overview"
            className="group flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-mono font-bold transition shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_25px_rgba(16,185,129,0.5)]"
          >
            <span>Launch Agent</span>
            <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>
      </div>
    </header>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ShieldCheck,
  Cpu,
  Sparkles,
  Terminal,
  Globe2,
  AlertTriangle,
  PlayCircle,
  FileCode2,
  CheckCircle2,
  Layers,
  Dna,
  SplitSquareVertical,
  ChevronDown,
  RefreshCw,
  Lock,
  GitBranch,
  Flame
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { api } from "@/lib/api";

export default function LandingPage() {
  const router = useRouter();
  const [activeStep, setActiveStep] = useState<number>(0);
  const [seeding, setSeeding] = useState(false);
  const [faqOpen, setFaqOpen] = useState<number | null>(null);

  const handleQuickDemo = async () => {
    setSeeding(true);
    try {
      await api.seedDemoProject();
      router.push("/app/overview");
    } catch (e: any) {
      alert("Failed to seed demo: " + e.message);
    } finally {
      setSeeding(false);
    }
  };

  // 5-stage interactive hero demonstration state
  const demoStages = [
    {
      id: "analysis",
      title: "1. AST Code Analysis",
      badge: "RISK DETECTED",
      badgeColor: "text-amber-400 bg-amber-400/10 border-amber-400/30",
      file: "ecommerce_payment/discounts.py",
      summary: "Static AST parser identifies boundary comparison defect and unguarded division on line 32.",
      snippet: `if tier == "executive" or (tier == "platinum" and order_amount >= 500):
    # BUGGY LOGIC: Over-discounts Platinum tier orders at $500 boundary
    discount_rate = 0.50  # Should be 0.25!
elif tier == "platinum":
    discount_rate = 0.25`,
      outputType: "Finding",
      findingTitle: "Critical Boundary Tier Misconfiguration",
      findingDesc: "Order threshold condition `>= 500` prematurely satisfies executive tier rule."
    },
    {
      id: "generation",
      title: "2. Test Synthesis",
      badge: "GENERATED & REVIEWED",
      badgeColor: "text-cyan-400 bg-cyan-400/10 border-cyan-400/30",
      file: "tests/test_discounts.py",
      summary: "AI QA Agent synthesizes boundary test targeting the exact $500 Platinum tier condition.",
      snippet: `def test_platinum_tier_threshold_discount():
    order_amount = 500.0
    items_count = 4
    tier = "platinum"
    
    actual_final = calculate_loyalty_discount(order_amount, items_count, tier)
    expected_final = 375.0  # $500 - 25% ($125)
    
    assert actual_final == expected_final`,
      outputType: "Test Spec",
      findingTitle: "Target: calculate_loyalty_discount",
      findingDesc: "Preconditions: order_amount = 500.0, member_tier = 'platinum'"
    },
    {
      id: "execution",
      title: "3. Isolated Execution",
      badge: "TEST FAILED",
      badgeColor: "text-rose-400 bg-rose-400/10 border-rose-400/30",
      file: "sandbox_run_8f92a10",
      summary: "Test executed in ephemeral sandbox subprocess. Assertion failed as expected, catching the flaw!",
      snippet: `pytest -v tests/test_discounts.py
============================= FAILURES =============================
_________________ test_platinum_tier_threshold_discount _________________
>   assert actual_final == expected_final
E   AssertionError: Expected final total $375.0, but got $250.0
    due to boundary error.
----------------------- 1 failed, 2 passed in 0.04s -----------------------`,
      outputType: "Execution Evidence",
      findingTitle: "Empirical Result: FAILED",
      findingDesc: "Expected 375.0 | Actual 250.0 (Execution duration: 38ms)"
    },
    {
      id: "investigation",
      title: "4. Failure Investigation",
      badge: "DIAGNOSTIC PROVEN",
      badgeColor: "text-indigo-400 bg-indigo-400/10 border-indigo-400/30",
      file: "evidence_diagnostic",
      summary: "Agent differentiates strict execution evidence from diagnostic inference, isolating root cause.",
      snippet: `[Empirical Evidence]: AssertionError: assert 250.0 == 375.0
[Likely Cause]: Condition 'order_amount >= 500' evaluated to True for 
Platinum tier, applying 50% discount ($250) instead of 25% discount ($125).
[Confidence Score]: 0.98
[Recommended Action]: Decouple Executive tier from Platinum threshold check.`,
      outputType: "Diagnostic Report",
      findingTitle: "Root Cause Isolated",
      findingDesc: "Empirical discrepancy matches boundary misclassification with 98% confidence."
    },
    {
      id: "fix",
      title: "5. Fix Review & Verification",
      badge: "VERIFIED IN SANDBOX",
      badgeColor: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30",
      file: "ecommerce_payment/discounts.py (diff)",
      summary: "Candidate code patch generated. Verified by re-running the test suite in the sandbox — now passing!",
      snippet: `--- a/ecommerce_payment/discounts.py
+++ b/ecommerce_payment/discounts.py
@@ -31,3 +31,4 @@
-    if tier == "executive" or (tier == "platinum" and order_amount >= 500):
-        discount_rate = 0.50
+    if tier == "executive" and order_amount >= 1000:
+        discount_rate = 0.50
+    elif tier == "platinum" and order_amount >= 500:
+        discount_rate = 0.25`,
      outputType: "Verified Patch",
      findingTitle: "Status: VERIFIED",
      findingDesc: "All 3 tests passed upon re-execution. Quality Gate evaluates to PASSED."
    }
  ];

  const faqs = [
    {
      q: "Does Checkmate AI require a paid OpenAI or Anthropic API key?",
      a: "No. Checkmate AI is completely usable out-of-the-box without any paid third-party AI keys. It natively supports local offline inference through Ollama (e.g. qwen2.5-coder, llama3) and includes a robust Deterministic Heuristic QA Rule Engine that performs full AST static analysis, test planning, failure diagnosis, and patch synthesis without an external LLM."
    },
    {
      q: "How does Checkmate AI execute untrusted source code safely?",
      a: "All test executions are strictly isolated from the web server process. Tests run inside ephemeral sandbox directories with strict timeouts (45 seconds), memory and output caps, and argument arrays that prevent shell injection. No raw shell strings are ever interpolated."
    },
    {
      q: "How does the system distinguish between AI proposals and verified results?",
      a: "Checkmate AI follows a strict philosophical model: A potential defect is identified by static analysis; a test is proposed by an AI model; a test must be reviewed; a test must actually execute; a failure must provide empirical evidence; a patch is suggested; and a patch is only labelled 'VERIFIED' once re-tested in the sandbox."
    },
    {
      q: "What testing types are supported?",
      a: "Checkmate AI supports Unit testing, Boundary & Negative testing, OpenAPI/Swagger 3.0 API testing with SSRF protection, Playwright browser web UI testing, Coverage.py statement/branch instrumentation, and AST Mutation Testing."
    }
  ];

  return (
    <div className="min-h-screen bg-[#080C14] text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      <Navbar />

      {/* Hero Section */}
      <section className="relative pt-16 pb-24 px-6 overflow-hidden radial-glow border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto">
          {/* Eyebrow */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-mono font-semibold tracking-wider uppercase mb-6">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Autonomous QA Engineering Agent
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Hero Pitch */}
            <div className="lg:col-span-6 space-y-6">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08]">
                Every change deserves <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400">proof.</span>
              </h1>
              <p className="text-base sm:text-lg text-slate-300 font-light leading-relaxed max-w-xl">
                Coding agents ship features faster than teams can verify them. What you need is an independent testing agent: inspect source code, generate traceable tests, execute in an isolated sandbox, and investigate defects with evidence.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2">
                <Link
                  href="/app/overview"
                  className="flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-sm font-mono font-bold transition shadow-[0_0_25px_rgba(52,211,153,0.35)]"
                >
                  <span>Open Agent Workspace</span>
                  <ArrowRight size={16} />
                </Link>

                <button
                  onClick={handleQuickDemo}
                  disabled={seeding}
                  className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-sm font-mono font-medium transition hover:border-slate-500"
                >
                  <RefreshCw size={15} className={seeding ? "animate-spin text-emerald-400" : "text-emerald-400"} />
                  <span>{seeding ? "Seeding Demo..." : "1-Click Payment Demo"}</span>
                </button>
              </div>

              {/* Guarantees */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-800/80 text-xs text-slate-400 font-mono">
                <div>
                  <div className="text-white font-bold text-sm">Deterministic</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Isolated sandbox runner</div>
                </div>
                <div>
                  <div className="text-white font-bold text-sm">Zero Paid API</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Ollama & AST heuristics</div>
                </div>
                <div>
                  <div className="text-white font-bold text-sm">PostgreSQL</div>
                  <div className="text-slate-400 text-[11px] mt-0.5">Full relational audit trail</div>
                </div>
              </div>
            </div>

            {/* Right: Live Interactive Workflow Demonstration */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-slate-800 bg-[#0C1220]/90 backdrop-blur-2xl shadow-2xl p-5 overflow-hidden relative">
                {/* Demo Window Header */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-rose-500/80" />
                    <span className="w-3 h-3 rounded-full bg-amber-500/80" />
                    <span className="w-3 h-3 rounded-full bg-emerald-500/80" />
                    <span className="ml-2 font-mono text-xs text-slate-400">checkmate-agent-runtime</span>
                  </div>
                  <span className={`text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full border ${demoStages[activeStep].badgeColor}`}>
                    {demoStages[activeStep].badge}
                  </span>
                </div>

                {/* Stage Selector Pills */}
                <div className="flex gap-1.5 overflow-x-auto pb-3 mb-3 border-b border-slate-800/60 no-scrollbar">
                  {demoStages.map((stage, idx) => (
                    <button
                      key={stage.id}
                      onClick={() => setActiveStep(idx)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono whitespace-nowrap transition ${
                        activeStep === idx
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold"
                          : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
                      }`}
                    >
                      {stage.title}
                    </button>
                  ))}
                </div>

                {/* Active Stage Body */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-400 flex items-center gap-1.5">
                      <FileCode2 size={13} className="text-emerald-400" />
                      {demoStages[activeStep].file}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      Step {activeStep + 1} of {demoStages.length}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed font-light">
                    {demoStages[activeStep].summary}
                  </p>

                  {/* Code / Output Block */}
                  <div className="bg-slate-950/90 rounded-lg p-3.5 border border-slate-800 font-mono text-xs text-slate-200 overflow-x-auto max-h-52 leading-relaxed">
                    <pre className="whitespace-pre">{demoStages[activeStep].snippet}</pre>
                  </div>

                  {/* Insight Callout */}
                  <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 flex items-start gap-3">
                    <Sparkles size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-semibold text-white">
                        {demoStages[activeStep].findingTitle}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {demoStages[activeStep].findingDesc}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Step Controls */}
                <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-800/80">
                  <span className="text-[11px] font-mono text-slate-400">
                    Live Demo Simulation
                  </span>
                  <button
                    onClick={() => setActiveStep((activeStep + 1) % demoStages.length)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-mono font-medium transition"
                  >
                    <span>{activeStep === demoStages.length - 1 ? "Restart Cycle" : "Next Stage"}</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product Workflow Section */}
      <section id="workflow" className="py-24 px-6 border-b border-slate-800/80 bg-[#070B12]">
        <div className="max-w-7xl mx-auto space-y-16">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-400">
              The Autonomous Pipeline
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              From source code to verified release proof
            </h2>
            <p className="text-slate-400 text-sm leading-relaxed">
              Every stage of the quality lifecycle operates with transparency, traceable evidence, and human review before changes touch production.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 font-mono font-bold">
                01
              </div>
              <h3 className="text-base font-semibold text-white">Inspect & Identify Risks</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                AST parser scans abstract syntax trees for hardcoded secrets, SQL concatenation, unguarded dictionary lookups, and unhandled division by zero.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3">
              <div className="w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 font-mono font-bold">
                02
              </div>
              <h3 className="text-base font-semibold text-white">Synthesize Traceable Tests</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Generates unit, boundary, negative, and security test cases. Tests are stored with explicit review states (Draft, Reviewed, Accepted) and version history.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3">
              <div className="w-10 h-10 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 font-mono font-bold">
                03
              </div>
              <h3 className="text-base font-semibold text-white">Execute in Isolated Sandbox</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Executes tests in ephemeral subprocess sandboxes with timeouts and memory bounds. Never executes untrusted code inside the main server process.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3">
              <div className="w-10 h-10 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400 font-mono font-bold">
                04
              </div>
              <h3 className="text-base font-semibold text-white">Evidence-Backed Investigation</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Combines empirical execution outputs, assertion mismatches, and line-level stack traces to infer root cause without inventing nonexistent bugs.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3">
              <div className="w-10 h-10 rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400 font-mono font-bold">
                05
              </div>
              <h3 className="text-base font-semibold text-white">Controlled Fix Review & Diff</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Inspect unified diffs side-by-side. Patches are never auto-applied: only user-accepted changes are tested in the sandbox and marked VERIFIED.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3">
              <div className="w-10 h-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 font-mono font-bold">
                06
              </div>
              <h3 className="text-base font-semibold text-white">Quality Gates Audit</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Evaluates stored pass rates, measured statement coverage, and mutation testing scores against release thresholds. Never fakes missing results.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Showcase: Generative Intent, Deterministic Core */}
      <section id="architecture" className="py-24 px-6 border-b border-slate-800/80 bg-[#080C14]">
        <div className="max-w-7xl mx-auto space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-400">
                The Engineering Philosophy
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                Generative intent, <br />
                <span className="text-emerald-400">deterministic core.</span>
              </h2>
              <p className="text-slate-300 text-sm leading-relaxed">
                Large language models are creative, but testing requires exact mathematical certainty. A chat model can hallucinate that code works; Checkmate AI proves it works by compiling, instrumenting, and executing tests in isolated sandboxes.
              </p>

              <div className="space-y-3 text-xs font-mono">
                <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center gap-3">
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                  <span>Static finding ≠ Model hypothesis</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center gap-3">
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                  <span>Proposed test ≠ Executed test run</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center gap-3">
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                  <span>Suggested fix ≠ Verified release patch</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="p-6 rounded-2xl border border-slate-800 bg-slate-900/40 backdrop-blur-xl space-y-6">
                <div className="text-xs font-mono uppercase tracking-widest text-slate-400 font-bold">
                  System Architecture Comparison
                </div>

                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-rose-500/20 bg-rose-500/5 space-y-1.5">
                    <div className="text-xs font-bold text-rose-400 font-mono">Generic Chatbot Testing</div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Accepts code in prompt, outputs hypothetical tests, claims code is bug-free without running it. Inability to reproduce failures or measure real coverage.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 space-y-1.5">
                    <div className="text-xs font-bold text-emerald-400 font-mono">Checkmate AI Autonomous Agent</div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Extracts AST symbols, generates executable test files, runs pytest in an isolated subprocess, captures real exit codes and stack traces, and persists relational audit logs in PostgreSQL.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Section */}
      <section className="py-24 px-6 border-b border-slate-800/80 bg-[#070B12]">
        <div className="max-w-7xl mx-auto space-y-16">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-400">
              Enterprise Suites
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-white">
              Comprehensive quality automation
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Link href="/app/api-testing" className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3 block">
              <Terminal size={22} className="text-cyan-400" />
              <h3 className="text-base font-semibold text-white">API Testing (OpenAPI)</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Import Swagger/OpenAPI 3.0 specs. Synthesize positive, negative, and boundary suites with SSRF guards and status/latency assertions.
              </p>
            </Link>

            <Link href="/app/browser-testing" className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3 block">
              <Globe2 size={22} className="text-indigo-400" />
              <h3 className="text-base font-semibold text-white">Playwright Web Testing</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Define and run automated browser workflows (navigate, fill, click, verify text) with step-by-step logs and visual outcomes.
              </p>
            </Link>

            <Link href="/app/coverage" className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3 block">
              <Layers size={22} className="text-emerald-400" />
              <h3 className="text-base font-semibold text-white">Coverage Instrumentation</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Coverage.py integration measures exact statement and branch coverage percentages, identifying untested code locations.
              </p>
            </Link>

            <Link href="/app/mutation" className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3 block">
              <Dna size={22} className="text-purple-400" />
              <h3 className="text-base font-semibold text-white">AST Mutation Testing</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Introduces operator mutations into source code to verify test detection capability and compute true Mutation Scores.
              </p>
            </Link>

            <Link href="/app/comparison" className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3 block">
              <SplitSquareVertical size={22} className="text-teal-400" />
              <h3 className="text-base font-semibold text-white">Run Comparison</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Compare test runs side-by-side to automatically detect regressions, newly recovered tests, and execution duration changes.
              </p>
            </Link>

            <Link href="/app/quality-gates" className="p-6 rounded-xl border border-slate-800 bg-slate-900/40 glass-card-hover space-y-3 block">
              <ShieldCheck size={22} className="text-emerald-400" />
              <h3 className="text-base font-semibold text-white">Release Quality Gates</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Configure threshold rules for pass rate, coverage, and critical defects to govern production release eligibility.
              </p>
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="py-24 px-6 border-b border-slate-800/80 bg-[#080C14]">
        <div className="max-w-4xl mx-auto space-y-12">
          <div className="text-center space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-400">
              Frequently Asked Questions
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-white">
              Technical Architecture & Verification
            </h2>
          </div>

          <div className="space-y-4">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="border border-slate-800 rounded-xl bg-slate-900/40 overflow-hidden transition"
              >
                <button
                  onClick={() => setFaqOpen(faqOpen === idx ? null : idx)}
                  className="w-full flex items-center justify-between p-5 text-left text-sm font-semibold text-white hover:text-emerald-400 transition"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    size={16}
                    className={`transition-transform duration-200 shrink-0 ml-4 ${
                      faqOpen === idx ? "rotate-180 text-emerald-400" : "text-slate-400"
                    }`}
                  />
                </button>
                {faqOpen === idx && (
                  <div className="px-5 pb-5 text-xs text-slate-400 leading-relaxed border-t border-slate-800/40 pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="py-20 px-6 bg-gradient-to-b from-[#080C14] to-[#0B1324] text-center">
        <div className="max-w-4xl mx-auto space-y-6">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Prove quality before you deploy.
          </h2>
          <p className="text-slate-400 text-sm max-w-xl mx-auto leading-relaxed">
            Experience how Checkmate AI turns code and specifications into evidence-backed test results and verified fixes.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <Link
              href="/app/overview"
              className="px-6 py-3.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-mono font-bold transition shadow-[0_0_25px_rgba(52,211,153,0.3)]"
            >
              Enter Application Workspace
            </Link>
            <button
              onClick={handleQuickDemo}
              disabled={seeding}
              className="px-5 py-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-mono font-medium transition"
            >
              {seeding ? "Loading Demo..." : "Load Seeded Demo Project"}
            </button>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}

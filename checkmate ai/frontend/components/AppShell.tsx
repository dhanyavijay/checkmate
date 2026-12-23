"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FolderGit2,
  FileCode2,
  Sparkles,
  PlayCircle,
  AlertTriangle,
  GitCompare,
  Terminal,
  Globe2,
  PieChart,
  Dna,
  ShieldCheck,
  SplitSquareVertical,
  FileText,
  Activity,
  Cpu,
  Settings,
  ChevronLeft,
  ChevronRight,
  Bell,
  Search,
  ExternalLink,
  PlusCircle,
  CheckCircle2,
  RefreshCw
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { api } from "@/lib/api";

interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Workspace",
    items: [
      { name: "Overview", href: "/app/overview", icon: LayoutDashboard },
      { name: "Projects", href: "/app/projects", icon: FolderGit2 }
    ]
  },
  {
    title: "AI Quality Engineering",
    items: [
      { name: "Code Analysis", href: "/app/analysis", icon: FileCode2 },
      { name: "Test Generation", href: "/app/test-generation", icon: Sparkles },
      { name: "Test Execution", href: "/app/execution", icon: PlayCircle },
      { name: "Failure Investigation", href: "/app/investigation", icon: AlertTriangle },
      { name: "Fix Review", href: "/app/fixes", icon: GitCompare }
    ]
  },
  {
    title: "Testing Suites",
    items: [
      { name: "API Testing", href: "/app/api-testing", icon: Terminal },
      { name: "Browser Testing", href: "/app/browser-testing", icon: Globe2 },
      { name: "Coverage & Quality", href: "/app/coverage", icon: PieChart },
      { name: "Mutation Testing", href: "/app/mutation", icon: Dna }
    ]
  },
  {
    title: "Release & Insights",
    items: [
      { name: "Quality Gates", href: "/app/quality-gates", icon: ShieldCheck },
      { name: "Run Comparison", href: "/app/comparison", icon: SplitSquareVertical },
      { name: "Reports", href: "/app/reports", icon: FileText }
    ]
  },
  {
    title: "Administration",
    items: [
      { name: "Activity", href: "/app/activity", icon: Activity },
      { name: "Integrations", href: "/app/integrations", icon: Cpu },
      { name: "Settings", href: "/app/settings", icon: Settings }
    ]
  }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    loadProjects();
    loadNotifications();
  }, []);

  const loadProjects = async () => {
    try {
      const list = await api.getProjects();
      setProjects(list);
      if (list.length > 0 && !selectedProjectId) {
        setSelectedProjectId(list[0].id);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadNotifications = async () => {
    try {
      const list = await api.getNotifications();
      setNotifications(list);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await api.seedDemoProject();
      await loadProjects();
      router.push("/app/projects");
    } catch (e: any) {
      alert("Failed to seed demo: " + e.message);
    } finally {
      setSeeding(false);
    }
  };

  // Determine page title from pathname
  const currentItem = NAV_GROUPS.flatMap((g) => g.items).find((item) => item.href === pathname);
  const pageTitle = currentItem ? currentItem.name : "Checkmate AI Workspace";

  return (
    <div className="flex h-screen bg-[#080C14] text-slate-100 overflow-hidden font-sans">
      {/* Sidebar */}
      <aside
        className={`flex flex-col border-r border-slate-800/80 bg-[#0B0F19]/95 backdrop-blur-xl transition-all duration-300 z-30 shrink-0 ${
          collapsed ? "w-18" : "w-68"
        }`}
      >
        {/* Sidebar Header */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800/60">
          <Link href="/" className="flex items-center gap-2 overflow-hidden">
            <Logo size="sm" iconOnly={collapsed} />
          </Link>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>

        {/* Project Selector dropdown */}
        {!collapsed && (
          <div className="px-3 pt-3 pb-2 border-b border-slate-800/40">
            <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-semibold mb-1 block">
              Active Project
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full bg-slate-900/90 text-xs text-slate-200 border border-slate-700/60 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-emerald-500 font-mono"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.is_demo ? "★" : ""}
                  </option>
                ))}
                {projects.length === 0 && <option value="">No projects loaded</option>}
              </select>
              <button
                onClick={handleSeedDemo}
                disabled={seeding}
                title="1-Click Seed Payment Demo"
                className="p-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-md text-xs shrink-0 transition"
              >
                <PlusCircle size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <div className="px-2 text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
                  {group.title}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.name : undefined}
                    className={`flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium transition-all ${
                      isActive
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold shadow-[0_0_12px_rgba(16,185,129,0.15)]"
                        : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/50"
                    } ${collapsed ? "justify-center px-0" : ""}`}
                  >
                    <Icon size={17} className={`shrink-0 ${isActive ? "text-emerald-400" : "text-slate-400"}`} />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer with system status */}
        <div className="p-3 border-t border-slate-800/60 bg-slate-900/30">
          {!collapsed ? (
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-mono text-[10px] text-slate-300">SANDBOX ACTIVE</span>
              </div>
              <Link href="/" className="hover:text-emerald-400 flex items-center gap-1 font-mono text-[10px]">
                Home <ExternalLink size={10} />
              </Link>
            </div>
          ) : (
            <div className="flex justify-center">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="Execution Engine Active" />
            </div>
          )}
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-slate-800/80 bg-[#0B0F19]/80 backdrop-blur-md px-6 flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-slate-500 uppercase tracking-widest">
              WORKSPACE
            </span>
            <span className="text-slate-600 font-mono">/</span>
            <h1 className="text-sm font-semibold tracking-tight text-white">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-3">
            {/* Quick Demo Seeder Button */}
            <button
              onClick={handleSeedDemo}
              disabled={seeding}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-medium bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 transition shadow-sm"
            >
              <RefreshCw size={12} className={seeding ? "animate-spin" : ""} />
              {seeding ? "Seeding..." : "Load Payment Microservice Demo"}
            </button>

            {/* Notification button */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 transition relative"
                title="Notifications"
              >
                <Bell size={16} />
                {notifications.some((n) => !n.is_read) && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-400 rounded-full ring-2 ring-slate-900" />
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-slate-900/95 border border-slate-800 rounded-xl shadow-2xl p-3 z-50 backdrop-blur-xl">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-2">
                    <span className="text-xs font-semibold text-white">Notifications</span>
                    <button
                      onClick={async () => {
                        await api.markNotificationsRead();
                        loadNotifications();
                      }}
                      className="text-[10px] text-emerald-400 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-4">No new notifications</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-2 rounded-lg bg-slate-800/40 text-xs">
                          <div className="font-semibold text-slate-200">{n.title}</div>
                          <div className="text-slate-400 text-[11px] mt-0.5">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="flex items-center gap-2 pl-3 border-l border-slate-800/80">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center font-bold text-xs text-slate-950">
                QA
              </div>
              <div className="text-left hidden md:block">
                <div className="text-xs font-semibold text-slate-200 leading-none">Lead QA Architect</div>
                <div className="text-[10px] font-mono text-emerald-400 leading-none mt-1">Autonomous Mode</div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content Body */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#080C14]">
          {children}
        </main>
      </div>
    </div>
  );
}
